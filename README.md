<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## API Documentation

Dokumentasi lengkap semua endpoint API (untuk frontend/AI) tersedia di [docs/API_ENDPOINTS.md](docs/API_ENDPOINTS.md).
Swagger UI juga tersedia di `GET /api` saat aplikasi berjalan.

## Database

Aplikasi memakai MySQL/MariaDB dengan akses via Prisma. Ada tiga database di server:

| Database | Peran |
|---|---|
| `kasir_staging` | Data asli/live (production) — **jangan diubah dari backend dev** |
| `kasir_dev` | Database pengembangan — dipakai oleh `.env` |
| `kasir_dev_backup_YYYYMMDDHHMMSS` | Backup dev, dibuat otomatis setiap kali sinkronisasi berjalan |

Skema database selalu berubah lewat **Prisma Migrate**, bukan dengan mengedit tabel langsung:

```bash
# saat membuat perubahan skema di development
npx prisma migrate dev --name nama_perubahan

# menerapkan migrasi yang sudah ada (mis. setelah pull / di server)
npx prisma migrate deploy

# cek migrasi mana yang belum diterapkan
npx prisma migrate status
```

### Menyegarkan data dev dari staging

Ketika data `kasir_staging` bertambah dan Anda ingin data terbaru di `kasir_dev`, jalankan:

```bash
npm run db:sync
```

Yang dilakukan skrip `scripts/sync-staging-to-dev.js`:

1. Membuat **backup penuh** `kasir_dev` ke `kasir_dev_backup_<timestamp>` (semua tabel aplikasi + jumlah baris divalidasi). Tabel `_prisma_migrations` **tidak** ikut dibackup — riwayat migrasi dikelola Prisma, bukan data aplikasi.
2. Mengosongkan lalu mengisi ulang tabel transaksi dari staging, **ID asli dipertahankan**: `Barang`, `Penjualan`, `DetailPenjualan`, `Penerimaan`, `DetailPenerimaan`.
3. Tabel `User` (beserta password) dan master lain tidak disentuh.
4. Verifikasi otomatis: jumlah baris per tabel + 15 relasi foreign key (nilai `NULL` diabaikan, bukan dianggap rusak).
5. `auto_increment` dilaporkan setelah salin supaya insert baru tidak menabrak ID lama.

Skrip memakai flag `--confirm` (sudah dipasang di `npm run db:sync`) sebagai pengaman, dan menolak berjalan jika `STAGING_DB` sama dengan `DEV_DB`.

**Skenario khusus** (memakai variabel lingkungan, aman untuk PowerShell maupun bash):

```bash
# uji dulu tanpa menyentuh kasir_dev (menulis ke database sementara)
# nama database WAJIB berakhiran "_dryrun"
$env:TARGET_DB='kasir_dev_dryrun'; npm run db:sync          # PowerShell
TARGET_DB=kasir_dev_dryrun npm run db:sync                 # bash

# cek ulang hasil sinkronisasi terakhir (read-only, tidak mengubah apa pun)
npm run db:verify

# batalkan: kembalikan kasir_dev ke kondisi sebelum sinkronisasi
$env:RESTORE_FROM='kasir_dev_backup_20261206002030'; npm run db:sync   # PowerShell
RESTORE_FROM=kasir_dev_backup_20261206002030 npm run db:sync           # bash
```

Bila memanggil skrip langsung dengan `node`, tersedia flag setara yang lebih ringkas:

```bash
node scripts/sync-staging-to-dev.js --confirm
node scripts/sync-staging-to-dev.js --confirm --target=kasir_dev_dryrun
node scripts/sync-staging-to-dev.js --verify
node scripts/sync-staging-to-dev.js --confirm --restore=kasir_dev_backup_20261205235106
```

> Catatan: pada npm 10 + PowerShell, `npm run db:sync -- --target=...` **tidak** meneruskan argumen ke skrip, jadi gunakan variabel lingkungan seperti di atas.

Setelah uji coba, hapus database sementara dan backup yang sudah tidak diperlukan:

```sql
DROP DATABASE IF EXISTS kasir_dev_dryrun;
DROP DATABASE kasir_dev_backup_20261205235106;
```

**Catatan:**

- Jika ada migrasi baru yang belum diterapkan (`prisma migrate status`), jalankan `prisma migrate deploy` **sebelum** sinkronisasi.
- Restore tidak menyentuh `_prisma_migrations`, karena riwayat migrasi dikelola Prisma, bukan bagian data aplikasi.
- Kolom yang hanya ada di dev (mis. `Penerimaan.termin`, `metode`, `supplierId`) diisi nilai default saat data staging tidak punya kolom tersebut.
- Tabel yang hanya ada di dev (mis. `ReturBarang`, `PembayaranPenerimaan`) tidak diisi dari staging karena tidak ada di sana.
- Skrip membaca kredensial dari `DATABASE_URL` di `.env`; nama database di URL hanya dipakai sebagai peringatan jika tidak cocok dengan `DEV_DB` (target sebenarnya ditentukan `DEV_DB`/`TARGET_DB`).
- Skrip memakai driver `mariadb`, jadi tidak perlu memasang klien `mysql`/`mysqldump` di mesin.

## Environment Configuration

The application uses `.env` files for environment configuration.

-   `.env`: Used for the development environment (points to `kasir_dev`).
-   `.env.production`: Used for the production environment (points to `kasir_staging`).

Make sure to create a `.env.production` file for the production environment and fill in the correct values for the following variables:

-   `DATABASE_URL`: The connection string for your production database.
-   `PORT`: The port the application should listen on in production.
-   `JWT_SECRET`: A long, random string to be used as the secret for signing JSON Web Tokens.

**Important:** Do not commit the `.env.production` file to version control. It should be managed securely.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run build
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
