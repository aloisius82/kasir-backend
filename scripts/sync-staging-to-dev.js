/**
 * Menyalin data tabel terpilih dari database staging ke database development.
 *
 * - Backup penuh database dev dibuat lebih dulu (schema + data) ke <prefix><timestamp>.
 * - Tabel target dikosongkan lalu diisi ulang dari staging (ID dipertahankan).
 * - Tabel User dan master lain tidak disentuh.
 *
 * Pemakaian:
 *   node scripts/sync-staging-to-dev.js --confirm                               (sinkron)
 *   node scripts/sync-staging-to-dev.js --confirm --target=kasir_dev_dryrun    (uji)
 *   node scripts/sync-staging-to-dev.js --verify                               (cek ulang)
 *   node scripts/sync-staging-to-dev.js --confirm --restore=kasir_dev_backup_YYYYMMDDHHMMSS
 *
 * Variabel lingkungan: CONFIRM, STAGING_DB, DEV_DB, TARGET_DB, VERIFY_ONLY, RESTORE_FROM.
 * Flag CLI --confirm / --verify / --target=<db> / --restore=<db> setara dengan variabel
 * lingkungan di atas dan lebih praktis dipakai lintas platform (npm run).
 */
require('dotenv').config();
const mariadb = require('mariadb');

const args = process.argv.slice(2);
if (args.includes('--confirm')) process.env.CONFIRM = 'YES';
if (args.includes('--verify')) process.env.VERIFY_ONLY = 'YES';
const targetArg = args.find((a) => a.startsWith('--target='));
if (targetArg) process.env.TARGET_DB = targetArg.split('=')[1];
const restoreArg = args.find((a) => a.startsWith('--restore='));
if (restoreArg) process.env.RESTORE_FROM = restoreArg.split('=')[1];

const STAGING_DB = process.env.STAGING_DB || 'kasir_staging';
const DEV_DB = process.env.DEV_DB || 'kasir_dev';
const TABLES = ['Barang', 'Penjualan', 'DetailPenjualan', 'Penerimaan', 'DetailPenerimaan'];
const BACKUP_PREFIX = 'kasir_dev_backup_';
const MAX_PACKET = 8 * 1024 * 1024;

const log = (msg) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
const qid = (name) => `\`${name.replace(/`/g, '``')}\``;
const qdb = (db, table) => `${qid(db)}.${qid(table)}`;

function parseDatabaseUrl(raw) {
  if (!raw) throw new Error('DATABASE_URL tidak di-set');
  const u = new URL(raw.replace(/^mysql:\/\//, 'http://'));
  return {
    host: u.hostname,
    port: Number(u.port) || 3306,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, '')),
  };
}

async function columnsOf(conn, db, table) {
  const rows = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ? ORDER BY ORDINAL_POSITION`,
    [db, table],
  );
  return rows.map((r) => r.COLUMN_NAME);
}

async function countOf(conn, db, table) {
  const [row] = await conn.query(`SELECT COUNT(*) AS n FROM ${qdb(db, table)}`);
  return Number(row.n);
}

async function baseTablesOf(conn, db) {
  const rows = await conn.query(
    `SELECT table_name AS t FROM information_schema.tables
     WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name`,
    [db],
  );
  return rows.map((r) => r.t);
}

async function createBackup(conn, stamp) {
  const backupDb = `${BACKUP_PREFIX}${stamp}`;
  log(`membuat backup ${DEV_DB} -> ${backupDb}`);
  await conn.query(`CREATE DATABASE ${qid(backupDb)} CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);

  // _prisma_migrations tidak ikut dibackup: riwayat migrasi dikelola Prisma,
  // dan memulihkannya bisa membuat migrasi yang sudah dijalankan "hilang" dari catatan.
  const tables = (await baseTablesOf(conn, DEV_DB)).filter((t) => t !== '_prisma_migrations');
  let total = 0;
  for (const t of tables) {
    await conn.query(`CREATE TABLE ${qdb(backupDb, t)} LIKE ${qdb(DEV_DB, t)}`);
    await conn.query(`INSERT INTO ${qdb(backupDb, t)} SELECT * FROM ${qdb(DEV_DB, t)}`);
    const [src, dst] = [await countOf(conn, DEV_DB, t), await countOf(conn, backupDb, t)];
    if (src !== dst) throw new Error(`backup tidak lengkap untuk ${t}: ${src} != ${dst}`);
    total += dst;
    log(`  ${t}: ${dst} baris`);
  }
  log(`  total ${total} baris di ${tables.length} tabel`);
  return backupDb;
}

// Menyalin per potongan baris agar ukuran setiap query tetap di bawah max_allowed_packet.
async function copyTable(conn, targetDb, table, commonCols) {
  const rows = await conn.query(`SELECT * FROM ${qdb(STAGING_DB, table)}`);

  const sqlTypeByCol = {};
  const cols = await conn.query(
    `SELECT COLUMN_NAME AS c, COLUMN_TYPE AS t FROM information_schema.columns
     WHERE table_schema = ? AND table_name = ?`,
    [STAGING_DB, table],
  );
  cols.forEach((x) => (sqlTypeByCol[x.c] = x.t));

  const toSql = (col, v) => {
    if (v === null || v === undefined) return 'NULL';
    if (v instanceof Date) {
      const p = (n) => String(n).padStart(2, '0');
      const s = `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())} ${p(v.getHours())}:${p(v.getMinutes())}:${p(v.getSeconds())}`;
      const ms = v.getMilliseconds();
      return `'${ms ? `${s}.${String(ms).padStart(3, '0')}` : s}'`;
    }
    if (typeof v === 'bigint') return v.toString();
    if (Buffer.isBuffer(v)) return `X'${v.toString('hex')}'`;
    const type = sqlTypeByCol[col] || '';
    if (/^(tiny|small|medium|big)?int|^decimal|^numeric|^float|^double|^year/.test(type)) {
      return String(v);
    }
    if (/^(tiny|medium|long)?blob|^binary|^varbinary/.test(type) && typeof v === 'string') {
      return `X'${Buffer.from(v, 'utf8').toString('hex')}'`;
    }
    const escaped = String(v)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\0/g, '\\0')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/\x1a/g, '\\Z');
    return `'${escaped}'`;
  };

  const colSql = commonCols.map((c) => qid(c)).join(', ');
  let rowsPerStatement = 500;
  let copied = 0;
  let index = 0;
  while (index < rows.length) {
    const batch = rows.slice(index, index + rowsPerStatement);
    const values = batch
      .map((r) => `(${commonCols.map((c) => toSql(c, r[c])).join(', ')})`)
      .join(', ');
    const stmt = `INSERT INTO ${qdb(targetDb, table)} (${colSql}) VALUES ${values}`;
    if (Buffer.byteLength(stmt) > MAX_PACKET && rowsPerStatement > 1) {
      rowsPerStatement = Math.max(1, Math.floor(rowsPerStatement / 2));
      continue;
    }
    try {
      await conn.query(stmt);
    } catch (err) {
      throw new Error(`gagal insert ke ${table} (baris ${index}-${index + batch.length - 1}): ${err.message}`);
    }
    copied += batch.length;
    index += batch.length;
  }
  return copied;
}

async function replaceTables(conn, targetDb) {
  log(`\nmenimpa tabel di ${targetDb} dengan data dari ${STAGING_DB}`);
  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const t of TABLES) {
      const stagingCols = await columnsOf(conn, STAGING_DB, t);
      const devCols = await columnsOf(conn, DEV_DB, t);
      const common = devCols.filter((c) => stagingCols.includes(c));
      const devOnly = devCols.filter((c) => !stagingCols.includes(c));
      if (common.length === 0) throw new Error(`tidak ada kolom yang sama untuk ${t}`);

      log(`  ${t}: kosongkan (${await countOf(conn, targetDb, t)} baris)`);
      await conn.query(`TRUNCATE TABLE ${qdb(targetDb, t)}`);

      const copied = await copyTable(conn, targetDb, t, common);
      const note = devOnly.length ? ` (kolom dev-only dibiarkan default: ${devOnly.join(', ')})` : '';
      log(`  ${t}: ${copied} baris disalin` + note);
    }
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  }
}

async function verify(conn, targetDb = DEV_DB, referenceDb = STAGING_DB) {
  log(`\nverifikasi jumlah baris terhadap ${referenceDb}`);
  let ok = true;
  for (const t of TABLES) {
    const [ref, dst] = [await countOf(conn, referenceDb, t), await countOf(conn, targetDb, t)];
    const match = ref === dst;
    ok = ok && match;
    log(`  ${t}: ${referenceDb}=${ref} ${targetDb}=${dst} ${match ? 'OK' : 'MISMATCH'}`);
  }

  log('\nverifikasi integritas foreign key');
  const checks = [
    ['DetailPenjualan.penjualanId', 'DetailPenjualan', 'penjualanId', 'Penjualan'],
    ['DetailPenjualan.barangId', 'DetailPenjualan', 'barangId', 'Barang'],
    ['DetailPenerimaan.penerimaanId', 'DetailPenerimaan', 'penerimaanId', 'Penerimaan'],
    ['DetailPenerimaan.barangId', 'DetailPenerimaan', 'barangId', 'Barang'],
    ['DetailStockOpname.barangId', 'DetailStockOpname', 'barangId', 'Barang'],
    ['DetailReturBarang.barangId', 'DetailReturBarang', 'barangId', 'Barang'],
    ['DetailOrder.barangId', 'DetailOrder', 'barangId', 'Barang'],
    ['Stok.barangId', 'Stok', 'barangId', 'Barang'],
    ['transaksiBarang.barangId', 'transaksiBarang', 'barangId', 'Barang'],
    ['Barang.kategoriId', 'Barang', 'kategoriId', 'Kategori'],
    ['Barang.saleLokasiId', 'Barang', 'saleLokasiId', 'Lokasi'],
    ['Penjualan.userId', 'Penjualan', 'userId', 'User'],
    ['Penerimaan.userId', 'Penerimaan', 'userId', 'User'],
    ['PembayaranPenerimaan.penerimaanId', 'PembayaranPenerimaan', 'penerimaanId', 'Penerimaan'],
    ['PembayaranPenerimaan.userId', 'PembayaranPenerimaan', 'userId', 'User'],
  ];
  for (const [label, child, fkCol, parent] of checks) {
    const [r] = await conn.query(
      `SELECT COUNT(*) AS n FROM ${qdb(targetDb, child)} c
       LEFT JOIN ${qdb(targetDb, parent)} p ON p.id = c.${qid(fkCol)}
       WHERE p.id IS NULL AND c.${qid(fkCol)} IS NOT NULL`,
    );
    const bad = Number(r.n);
    ok = ok && bad === 0;
    log(`  ${label}: ${bad === 0 ? 'OK' : `${bad} yatim`}`);
  }
  return ok;
}

async function restoreFrom(conn, backupDb) {
  const exists = await conn.query(
    `SELECT COUNT(*) AS n FROM information_schema.schemata WHERE schema_name = ?`,
    [backupDb],
  );
  if (Number(exists[0].n) === 0) throw new Error(`database backup "${backupDb}" tidak ditemukan`);

  log(`mengembalikan ${DEV_DB} dari backup ${backupDb}`);
  const backupTables = (await baseTablesOf(conn, backupDb)).filter((t) => t !== '_prisma_migrations');
  const devTables = await baseTablesOf(conn, DEV_DB);
  const missing = backupTables.filter((t) => !devTables.includes(t));
  if (missing.length) {
    throw new Error(
      `tabel berikut ada di backup tetapi tidak ada di ${DEV_DB}: ${missing.join(', ')}. ` +
        'Jalankan migrasi yang sesuai lebih dulu (prisma migrate deploy).',
    );
  }

  await conn.query('SET FOREIGN_KEY_CHECKS = 0');
  try {
    for (const t of backupTables) {
      await conn.query(`TRUNCATE TABLE ${qdb(DEV_DB, t)}`);
      await conn.query(`INSERT INTO ${qdb(DEV_DB, t)} SELECT * FROM ${qdb(backupDb, t)}`);
      const [want, got] = [await countOf(conn, backupDb, t), await countOf(conn, DEV_DB, t)];
      if (want !== got) throw new Error(`restore tidak lengkap untuk ${t}: ${want} != ${got}`);
      log(`  ${t}: ${got} baris`);
    }
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
  }
  log(`restore ${backupTables.length} tabel dari ${backupDb} selesai`);
}

async function main() {
  const verifyOnly = process.env.VERIFY_ONLY === 'YES';
  if (!verifyOnly && process.env.CONFIRM !== 'YES') {
    throw new Error('Set CONFIRM=YES untuk menjalankan penyalinan data');
  }
  if (STAGING_DB === DEV_DB) throw new Error('STAGING_DB dan DEV_DB tidak boleh sama');

  const cfg = parseDatabaseUrl(process.env.DATABASE_URL);
  if (cfg.database !== DEV_DB) {
      console.warn(
        `PERINGATAN: DATABASE_URL menunjuk ke "${cfg.database}", bukan "${DEV_DB}". ` +
          `Kredensial tetap dipakai; target ditentukan oleh DEV_DB.`,
      );
  }

  const targetDb = process.env.TARGET_DB || DEV_DB;
  const dryRun = targetDb !== DEV_DB;
  if (dryRun && !targetDb.endsWith('_dryrun')) {
    throw new Error(
      `TARGET_DB "${targetDb}" ditolak. Mode uji hanya boleh menulis ke database berakhiran "_dryrun" ` +
        'agar tidak ada database lain yang tertimpa.',
    );
  }

    const conn = await mariadb.createConnection({ ...cfg, multipleStatements: false });
    try {
      log(`terhubung ke ${cfg.host}:${cfg.port} sebagai ${cfg.user}`);

      if (process.env.VERIFY_ONLY === 'YES') {
        const ok = await verify(conn, targetDb);
        log(ok ? 'HASIL VERIFIKASI: SUKSES' : 'HASIL VERIFIKASI: ADA MASALAH');
        if (!ok) process.exitCode = 1;
        return;
      }

      if (process.env.RESTORE_FROM) {
        if (dryRun) throw new Error('RESTORE_FROM tidak boleh digabungkan dengan TARGET_DB');
        await restoreFrom(conn, process.env.RESTORE_FROM);
        const ok = await verify(conn, DEV_DB, process.env.RESTORE_FROM);
        log(ok ? 'HASIL VERIFIKASI: SUKSES' : 'HASIL VERIFIKASI: ADA MASALAH');
        if (!ok) process.exitCode = 1;
        return;
      }

      if (dryRun) log(`MODE UJI: menyalin ke database sementara ${targetDb} (${DEV_DB} tidak disentuh)`);

    const [usersBefore] = await conn.query(
      `SELECT MD5(GROUP_CONCAT(id, username, password ORDER BY id)) AS h, COUNT(*) AS n FROM ${qdb(DEV_DB, 'User')}`,
    );

    let backupDb = '(tidak dibuat - mode uji)';
    if (dryRun) {
      await conn.query(`DROP DATABASE IF EXISTS ${qid(targetDb)}`);
      await conn.query(`CREATE DATABASE ${qid(targetDb)} CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);
      for (const t of await baseTablesOf(conn, DEV_DB)) {
        await conn.query(`CREATE TABLE ${qdb(targetDb, t)} LIKE ${qdb(DEV_DB, t)}`);
      }
      for (const t of ['User', 'Kategori', 'Lokasi', 'Supplier']) {
        await conn.query(`INSERT INTO ${qdb(targetDb, t)} SELECT * FROM ${qdb(DEV_DB, t)}`);
      }
      log(`database uji ${targetDb} disiapkan`);
    } else {
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      backupDb = await createBackup(conn, stamp);
    }

    await replaceTables(conn, targetDb);
    const ok = await verify(conn, targetDb);

    const [usersAfter] = await conn.query(
      `SELECT MD5(GROUP_CONCAT(id, username, password ORDER BY id)) AS h, COUNT(*) AS n FROM ${qdb(DEV_DB, 'User')}`,
    );
    const userUntouched =
      usersBefore.h === usersAfter.h && Number(usersBefore.n) === Number(usersAfter.n);
    log(`\ntabel User tidak berubah: ${userUntouched ? 'OK' : 'BERUBAH'}`);

    const ai = await conn.query(
      `SELECT table_name AS t, CAST(auto_increment AS CHAR) AS ai FROM information_schema.tables
       WHERE table_schema = ? AND table_name IN (${TABLES.map(() => '?').join(',')}) ORDER BY table_name`,
      [targetDb, ...TABLES],
    );
    log('auto_increment setelah salin: ' + ai.map((x) => `${x.t}=${x.ai}`).join(', '));

    log(`\nbackup: ${backupDb}`);
    log(ok && userUntouched ? 'HASIL: SUKSES' : 'HASIL: PERIKSA VERIFIKASI DI ATAS');
    if (!ok || !userUntouched) process.exitCode = 1;
    } finally {
      await conn.end();
    }
  }

main().catch((err) => {
  console.error('GAGAL:', err.message);
  process.exitCode = 1;
});