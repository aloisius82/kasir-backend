/**
 * Memperbaiki data penerimaan barang.
 *
 * Koneksi memakai DATABASE_URL dari .env di root proyek, mis.:
 *   mysql://user:password@host:3306/kasir_dev
 *
 * Pemakaian:
 *   node scripts/fix-perimaan-barang.js
 *   node scripts/fix-perimaan-barang.js kasir_dev
 */
require('dotenv').config({
    path: require('path').join(__dirname, '..', '.env')
})
const mariadb = require('mariadb')

const log = (msg) =>
    console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`)

function parseDatabaseUrl(raw) {
    if (!raw) throw new Error('DATABASE_URL tidak di-set di .env')
    const u = new URL(raw.replace(/^mysql:\/\//, 'http://'))
    return {
        host: u.hostname,
        port: Number(u.port) || 3306,
        user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
        database: decodeURIComponent(u.pathname.replace(/^\//, ''))
    }
}

async function main() {
    log('Starting the script...')

    const cfg = parseDatabaseUrl(process.env.DATABASE_URL)
    const databaseArg = process.argv[2]?.trim()
    if (databaseArg) cfg.database = databaseArg

    const conn = await mariadb.createConnection({
        ...cfg,
        multipleStatements: false
    })
    try {
        const [row] = await conn.query(
            'SELECT VERSION() AS version, DATABASE() AS db, CURRENT_USER() AS currentUser'
        )
        log(
            `terhubung ke ${cfg.host}:${cfg.port} | MariaDB ${row.version} | database ${row.db} | ${row.currentUser}`
        )

        await conn.beginTransaction()
        try {
            const rows = await conn.query(
                `SELECT s.id AS suplierId, s.nama AS supplier, p.*
                 FROM Penerimaan p
                 LEFT JOIN Supplier s ON p.pengirim = s.nama
                 WHERE s.id IS NOT NULL`
            )
            log(
                `ditemukan ${rows.length} penerimaan dengan supplier yang cocok`
            )
            if (rows.length > 0) console.table(rows)

            const ambiguousRows = await conn.query(
                `SELECT p.id, p.pengirim, p.supplierId,
                        MIN(s.id) AS selectedSupplierId,
                        GROUP_CONCAT(DISTINCT s.id ORDER BY s.id) AS matchingSupplierIds
                 FROM Penerimaan p
                 JOIN Supplier s ON p.pengirim = s.nama
                 GROUP BY p.id, p.pengirim, p.supplierId
                 HAVING COUNT(DISTINCT s.id) > 1`
            )
            if (ambiguousRows.length > 0) {
                log(
                    `${ambiguousRows.length} penerimaan memiliki supplier duplikat; dipilih ID terkecil`
                )
                console.table(ambiguousRows)
            }

            const result = await conn.query(
                `UPDATE Penerimaan p
                 JOIN (
                     SELECT nama, MIN(id) AS id
                     FROM Supplier
                     GROUP BY nama
                 ) s ON p.pengirim = s.nama
                 SET p.supplierId = s.id
                `
            )

            const paymentResult = await conn.query(
                `INSERT INTO PembayaranPenerimaan (
                    penerimaanId, jumlah, tanggal, metode, createdAt, updatedAt
                 )
                 SELECT p.id, p.total, p.tanggal, p.metode, p.createdAt, p.updatedAt
                 FROM Penerimaan p
                 WHERE p.metode = 'cash'
                   AND NOT EXISTS (
                       SELECT 1
                       FROM PembayaranPenerimaan pp
                       WHERE pp.penerimaanId = p.id
                   )`
            )
            const statusResult = await conn.query(
                `UPDATE Penerimaan p
                 SET p.status = 'lunas'
                 WHERE p.metode = 'cash'
                   AND p.status <> 'cancel'
                   AND EXISTS (
                       SELECT 1
                       FROM PembayaranPenerimaan pp
                       WHERE pp.penerimaanId = p.id
                   )`
            )
            await conn.commit()
            log(`${result.affectedRows} baris Penerimaan diperbarui`)
            log(
                `${paymentResult.affectedRows} pembayaran cash ditambahkan sebesar total penerimaan`
            )
            log(
                `${statusResult.affectedRows} penerimaan cash diubah menjadi lunas`
            )
        } catch (err) {
            await conn.rollback()
            throw err
        }
    } finally {
        await conn.end()
        log('koneksi ditutup')
    }
}

main().catch((err) => {
    console.error('GAGAL:', err.message)
    process.exitCode = 1
})
