# Dokumentasi Endpoint API — Kasir Backend

Dokumen ini adalah **referensi kontrak API** untuk dipakai oleh AI/frontend engineer.
Semua informasi diambil langsung dari kode di `src/` dan `prisma/schema.prisma`.

- **Framework**: NestJS 11 + Prisma 6 (MySQL/MariaDB)
- **Base URL (dev)**: `http://localhost:3000`
- **Global prefix**: tidak ada. Jadi `POST /user/login` = `http://localhost:3000/user/login`
- **Swagger UI**: `GET /api` · **OpenAPI JSON**: `GET /api-json`
- **Static frontend**: `GET /*` dilayani dari folder `public/`

---

## 1. Konvensi Umum

### 1.1 Autentikasi

Endpoint bertanda **Auth** wajib mengirim header:

```
Authorization: Bearer <access_token>
```

- Token adalah JWT dengan payload `{ sub: <userId>, role: <string> }`.
- **Masa berlaku token: 8 jam.** Tidak ada refresh token otomatis — gunakan `GET /user/renew-token` selagi token masih valid.
- Token tidak ada / tidak valid → `401 Unauthorized`.
- Endpoint bertanda **Admin** mengembalikan `401` jika `role !== "admin"`.

### 1.2 Role yang dikenal

```ts
type Role = 'user' | 'admin' | 'kasir' | 'owner' | 'finance'
```

Role default user baru: `'user'`.
Role yang benar-benar dicek kode: `admin` (manajemen user) dan `admin | kasir` (modul barang/stock opname).

### 1.3 Format response sukses

**Tidak ada envelope global.** Response sukses adalah objek/array apa adanya dari Prisma.

```json
{ "id": 12, "nama": "Indomie Goreng", "hargaJual": "3000" }
```

Beberapa endpoint membungkus sendiri:

```json
{ "status": "ok" }
{ "message": "Penjualan created", "data": { "...": "..." } }
```

### 1.4 Format response error

Format standar NestJS:

```json
{
  "statusCode": 400,
  "message": "Barang dengan id 5 tidak ditemukan",
  "error": "Bad Request"
}
```

`message` bisa **string atau array string**. Selalu tangani keduanya.
Status yang dipakai: `400`, `401`, `403`, `404`, `406`, `409`, `500`.

### 1.5 PENTING: tipe `Decimal` dikirim sebagai **string**

Semua kolom `Decimal` Prisma (harga, total, subtotal, hpp, bayar, kembalian) diserialisasi sebagai **string**:

```json
{
  "id": 7,
  "total": "47500.00",
  "bayar": "50000.00",
  "kembalian": "2500.00"
}
```

Frontend **wajib** `Number(value)` sebelum aritmetika. Jangan pakai `+` langsung (menjadi konkatenasi string).

Kolom `Int` (`qty`, `jumlah`, `countQty`, `selisih`, `stockOpnameId`, …) tetap number.
Kolom `DateTime` dikirim sebagai **ISO-8601 UTC** (contoh `2026-12-06T04:28:52.515Z`).

### 1.6 PENTING: validasi DTO tidak aktif secara global

`main.ts` tidak memasang `ValidationPipe` global. Decorator `class-validator` di DTO **tidak otomatis menolak request**, kecuali pada parameter yang secara eksplisit memakai `new ValidationPipe({ transform: true })`:

| Endpoint | Parameter tervalidasi |
|---|---|
| `POST /penerimaan-barang/add-detail` | body |
| `POST /penerimaan-barang/:id/pembayaran` | body |
| `POST /retur-barang`, `PATCH /retur-barang/:id` | body |
| `GET /penjualan/transaksi-harian`, `GET /penjualan/bulanan/per-barang` | query |

Di luar daftar itu hanya pengecekan manual di controller/service yang berlaku. Frontend harus memvalidasi di sisi client; jangan berharap `400` untuk field salah tipe kecuali yang didokumentasikan eksplisit.

### 1.7 Format tanggal & timezone

- Backend mengelompokkan laporan harian/bulanan memakai **UTC+7 (WIB)**: `CONVERT_TZ(tanggal, '+00:00', '+07:00')`.
- Parameter tanggal dari frontend: **`YYYY-MM-DD`**.
- Parameter bulan: **`YYYY-MM`**.
- `DateTime` di response adalah UTC; konversi ke WIB di frontend bila perlu.

### 1.8 Daftar Enum

```ts
type PaymentType = 'cash' | 'debit' | 'transfer'

type StatusPenerimaan =
  | 'open' | 'terima' | 'close' | 'lunas'
  | 'cancel' | 'jatuh_tempo'

type StatusOrder =
  | 'open' | 'proses' | 'terima' | 'jatuh_tempo' | 'close' | 'cancel'

type StockOpnameStatus = 'open' | 'deleted' | 'close' | 'cancel' | 'validate'

// nama enum di Prisma memang "Stokc"
type StokcOpnameType =
  | 'masuk' | 'keluar' | 'scrape' | 'expired'
  | 'minusQtyAdjustment' | 'initialQty' | 'qtyAdjustment' | 'countingQty'

type TransaksiBarangType =
  | 'masuk' | 'keluar' | 'penjualan' | 'adjustment'
  | 'scraping' | 'expired' | 'retur'

type UserStatus = 'active' | 'inactive' | 'suspended' | 'password_reset' | 'deleted'
```

---

## 2. Ringkasan Cepat (Quick Reference)

| Method | Path | Auth | Fungsi |
|---|---|---|---|
| POST | `/user/login` | – | Login, dapatkan token |
| POST | `/user/create` | Admin | Buat user |
| GET | `/user/profile` | Auth | Profil user login |
| POST | `/user/change-password` | Auth | Ganti password sendiri |
| PATCH | `/user/:id/role` | Admin | Ubah role user |
| GET | `/user/renew-token` | Auth | Perpanjang token |
| GET | `/user/user/list` | Admin | Daftar user |
| POST | `/user/user/reset-password` | Admin | Reset password ke default |
| POST | `/barang` | admin/kasir | Tambah barang |
| GET | `/barang?q=` | Auth | Cari barang (ringkas, non-paginated) |
| GET | `/barang/list` | Auth | Cari barang + paginasi |
| GET | `/barang/search` | Auth | Alias `/barang/list` |
| GET | `/barang/:id` | Auth | Detail barang |
| PUT | `/barang/:id` | admin/kasir | Update barang |
| DELETE | `/barang/:id` | admin/kasir | Nonaktifkan barang (soft delete) |
| GET | `/barang/stock-opname` | admin/kasir | Daftar stock opname |
| GET | `/barang/stock-opname/:id` | admin/kasir | Detail stock opname |
| POST | `/barang/stock-opname` | admin/kasir | Buat stock opname |
| POST | `/barang/stock-opname-add-detail` | admin/kasir | Tambah detail SO |
| PUT | `/barang/stock-opname-edit-detail/:id` | admin/kasir | Edit detail SO |
| PUT | `/barang/stock-opname-close/:id` | admin/kasir | Tutup SO |
| POST | `/penjualan` | Auth | Buat transaksi penjualan |
| GET | `/penjualan` | Auth | Semua penjualan |
| GET | `/penjualan/:id` | Auth | Detail penjualan |
| GET | `/penjualan/transaksi-harian?tanggal=` | Auth | Transaksi satu hari |
| GET | `/penjualan/bulanan/per-barang?bulan=` | Auth | Penjualan bulanan per barang |
| GET | `/penjualan/report/daily-items?date=` | Auth | Laporan item harian |
| GET | `/penjualan/report/monthly-items?month=` | Auth | Laporan item bulanan |
| GET | `/penjualan/report/daily-sales?date=` | Auth | Total penjualan harian |
| GET | `/penjualan/last7days` | Auth | Total penjualan 7 hari terakhir |
| POST | `/penjualan/print/receipt` | Auth | Cetak struk (legacy/stub) |
| POST | `/supplier` | Auth | Tambah supplier |
| GET | `/supplier` | Auth | Semua supplier |
| GET | `/supplier/list?supplierId=&barangId=` | Auth | Supplier + paginasi, filter dari penerimaan barang |
| GET | `/supplier/:id` | Auth | Detail supplier |
| PUT | `/supplier/:id` | Auth | Update supplier |
| DELETE | `/supplier/:id` | Auth | Hapus supplier (hard delete) |
| GET | `/penerimaan-barang?q=` | Auth | Daftar penerimaan barang |
| GET | `/penerimaan-barang/:id` | Auth | Detail penerimaan |
| POST | `/penerimaan-barang` | Auth | Buat penerimaan (menambah stok) |
| PATCH | `/penerimaan-barang/:id` | Auth | Update header penerimaan |
| POST | `/penerimaan-barang/add-detail` | Auth | Tambah 1 detail ke penerimaan |
| POST | `/penerimaan-barang/:id/pembayaran` | Auth | Tambah pembayaran ke penerimaan |
| DELETE | `/penerimaan-barang/:id/pembayaran/:pembayaranId` | Auth | Hapus pembayaran penerimaan |
| GET | `/retur-barang?q=` | Auth | Daftar retur barang |
| GET | `/retur-barang/:id` | Auth | Detail retur |
| POST | `/retur-barang` | Auth | Buat retur (mengurangi stok) |
| PATCH | `/retur-barang/:id` | Auth | Update retur |
| DELETE | `/retur-barang/:id` | Auth | Hapus retur (stok dikembalikan) |

---

## 3. Modul User & Auth

### 3.1 `POST /user/login`

Login dan mendapatkan JWT. **Auth**: tidak perlu.

**Body**

```json
{ "username": "admin", "password": "password123" }
```

**Response `201`**

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "username": "admin",
  "role": "admin"
}
```

**Error**

| Status | message | Penyebab |
|---|---|---|
| 404 | `User not found` | username tidak ada |
| 400 | `User and Password not match` | password salah |

`lastLogin` dan `lastActive` di-update fire-and-forget (tidak memblokir response).

---

### 3.2 `POST /user/create`

**Auth**: Auth + **Admin**.

**Body**

```json
{ "username": "kasir1", "password": "rahasia123", "role": "kasir" }
```

`role` opsional, default `"user"`.

**Response `201`**

```json
{ "status": "ok" }
```

**Error**: `406` `user already exist` · `500` `something error`

---

### 3.3 `GET /user/profile`

**Auth**: Auth.

**Response `200`**

```json
{ "id": 1, "username": "admin", "role": "admin" }
```

---

### 3.4 `POST /user/change-password`

**Auth**: Auth (hanya untuk user yang sedang login).

**Body** — perhatikan nama field `confrimNewPassword` (typo bawaan backend, **jangan dikoreksi** di client)

```json
{
  "oldPassword": "lama123",
  "newPassword": "baru123",
  "confrimNewPassword": "baru123"
}
```

**Response `201`**: `{ "status": "ok" }`

**Error**

| Status | message |
|---|---|
| 406 | `not match new password` (new ≠ confirm) |
| 401 | `password not match` (old salah) |
| 404 | `not found` |

---

### 3.5 `PATCH /user/:id/role`

**Auth**: Auth + **Admin**.

**Body**

```json
{ "role": "kasir" }
```

**Response `200`** — record user Prisma (termasuk `password` hash). Jangan render objek ini mentah; ambil `id`, `username`, `role` saja.

**Error**: `404` `User not found`

---

### 3.6 `GET /user/renew-token`

**Auth**: Auth.

**Response `200`**: `{ "access_token": "eyJ..." }`

Gunakan untuk mengganti token lama sebelum masa 8 jam habis.

---

### 3.7 `GET /user/user/list`

**Auth**: Auth, tetapi service menolak non-admin (`401 UNAUTHORIZED`).

**Response `200`**

```json
[
  { "id": 1, "username": "admin", "role": "admin" },
  { "id": 2, "username": "kasir1", "role": "kasir" }
]
```

---

### 3.8 `POST /user/user/reset-password`

**Auth**: Auth + **Admin**.

**Body**: `{ "userId": 2 }`

Password di-reset ke **`password123`** (hardcoded).

**Response `201`**: `{ "status": "ok" }`

**Error**: `404` `user not found`

---

## 4. Modul Barang

Struktur `Barang`: `id, nama, deskripsi?, hargaJual, hargaBeli, hargaBeliTerakhir, hpp, barcode?, kategoriId, saleLokasiId?, qty, inactive, createdAt, updatedAt`.

### 4.1 `POST /barang`

**Auth**: Auth + role `admin` atau `kasir`.

**Body**

```json
{
  "nama": "Indomie Goreng",
  "deskripsi": "Mie instan rasa goreng",
  "hargaJual": 3000,
  "hargaBeli": 2500,
  "barcode": "8998888123456",
  "kategoriId": 1
}
```

- `deskripsi`, `barcode` opsional.
- `barcode` kosong/whitespace otomatis menjadi `null`.
- Server mengisi `hargaBeliTerakhir = hargaBeli`, `hpp = hargaBeli`, `saleLokasiId = 1`.

**Response `201`** — barang baru + relasi `kategori`:

```json
{
  "id": 15,
  "nama": "Indomie Goreng",
  "deskripsi": "Mie instan rasa goreng",
  "hargaJual": "3000",
  "hargaBeli": "2500",
  "hargaBeliTerakhir": "2500",
  "hpp": "2500",
  "barcode": "8998888123456",
  "kategoriId": 1,
  "saleLokasiId": 1,
  "qty": 0,
  "inactive": false,
  "createdAt": "2026-12-06T04:28:52.515Z",
  "updatedAt": "2026-12-06T04:28:52.515Z",
  "kategori": { "id": 1, "nama": "Makanan", "createdAt": "...", "updatedAt": "..." }
}
```

**Error**: `500` bila `barcode` duplikat (unique constraint).

---

### 4.2 `GET /barang?q=<kataKunci>`

Pencarian ringan untuk dropdown/POS. **Auth**: Auth.

**Query**: `q` opsional (cocok ke `nama` atau `barcode`, `contains`).

**Response `200`** — hanya field ringkas:

```json
[
  { "id": 15, "nama": "Indomie Goreng", "barcode": "8998888123456", "hargaJual": "3000" }
]
```

Hanya barang `inactive = false`. Tanpa paginasi dan tanpa `qty`.

---

### 4.3 `GET /barang/list` dan `GET /barang/search`

Dua path ini **identik** (alias). **Auth**: Auth.

**Query params**

| Nama | Tipe | Default | Keterangan |
|---|---|---|---|
| `key` | string | `''` | kata kunci nama/barcode |
| `page` | number | `1` | halaman, mulai 1 |
| `num` | number | `10` | item per halaman |

**Response `200`**

```json
{
  "data": [
    {
      "id": 15,
      "nama": "Indomie Goreng",
      "hargaJual": "3000",
      "hargaBeli": "2500",
      "hargaBeliTerakhir": "2500",
      "hpp": "2500",
      "barcode": "8998888123456",
      "kategoriId": 1,
      "qty": 42,
      "inactive": false,
      "saleQty": 120
    }
  ],
  "total": 137,
  "page": 1,
  "num": 10,
  "totalPages": 14
}
```

- `saleQty` = total unit terjual sepanjang waktu.
- Urutan hasil **tidak dijamin** (tidak ada `orderBy`).

---

### 4.4 `GET /barang/:id`

**Auth**: Auth. `:id` harus integer (selain itu → `400` dari `ParseIntPipe`).

**Response `200`** — objek barang lengkap, atau **`null`** jika id tidak ada / `inactive = true`
(bukan 404). Tangani `null` di frontend.

---

### 4.5 `PUT /barang/:id`

**Auth**: Auth + `admin`/`kasir`. Semua field opsional.

```json
{
  "nama": "Indomie Goreng Special",
  "hargaJual": 3500,
  "hargaBeli": 2700,
  "barcode": "8998888123457",
  "kategoriId": 1
}
```

**Response `200`** — barang hasil update.

Catatan: `qty` **tidak** bisa diubah di sini (gunakan stock opname / penerimaan / retur).

---

### 4.6 `DELETE /barang/:id`

**Auth**: Auth + `admin`/`kasir`.

**Soft delete**: set `inactive = true`. Data tetap ada tapi hilang dari listing.

**Response `200`** — barang dengan `inactive: true`.

---

### 4.7 Stock Opname

Alur yang disarankan:

1. `POST /barang/stock-opname` → buat sesi SO (status `open`).
2. `POST /barang/stock-opname-add-detail` untuk tiap barang yang dihitung.
3. Opsional `PUT /barang/stock-opname-edit-detail/:id`.
4. `PUT /barang/stock-opname-close/:id` → status `close`.

#### `GET /barang/stock-opname`

**Auth**: Auth + `admin`/`kasir`. Daftar SO milik user login (tanpa detail), `createdAt` desc.

```json
[
  {
    "id": 3,
    "tanggal": "2026-12-06T00:00:00.000Z",
    "userId": 1,
    "remark": "SO bulanan",
    "status": "open",
    "createdAt": "2026-12-06T04:28:52.515Z",
    "updatedAt": "2026-12-06T04:28:52.515Z"
  }
]
```

#### `GET /barang/stock-opname/:id`

`:id` menerima bentuk khusus:

| Nilai `:id` | Perilaku |
|---|---|
| `all` | semua SO milik user |
| `open` / `close` / `cancel` / `validate` / `deleted` | SO terbaru milik user dengan status tersebut |
| angka | detail SO + `detailStockOpnames` |

**Response (id angka)**

```json
{
  "id": 3,
  "tanggal": "2026-12-06T00:00:00.000Z",
  "userId": 1,
  "remark": "SO bulanan",
  "status": "open",
  "detailStockOpnames": [
    {
      "id": 9,
      "stockOpnameId": 3,
      "barangId": 15,
      "countQty": 40,
      "dbQty": 42,
      "selisih": -2,
      "adjustmentType": "qtyAdjustment",
      "remark": "2 rusak",
      "namaBarang": "Indomie Goreng",
      "barcode": "8998888123456"
    }
  ]
}
```

**Error**: `404` `Stock opname with ID x not found` · `400` `Invalid stock opname ID: x`

#### `POST /barang/stock-opname`

**Body**

```json
{
  "tanggal": "2026-12-06",
  "remark": "SO bulanan",
  "type": "koreksi",
  "details": [
    { "barangId": 15, "countQty": 40, "remark": "2 rusak" }
  ]
}
```

`type` diterima tapi **diabaikan** (semua detail selalu `qtyAdjustment`).
`stockOpnameId` di `details` diabaikan (server pakai id SO baru).

**Response `201`** — header `StockOpname`:

```json
{
  "id": 3,
  "tanggal": "2026-12-06T00:00:00.000Z",
  "userId": 1,
  "remark": "SO bulanan",
  "status": "open",
  "createdAt": "...",
  "updatedAt": "..."
}
```

**Race condition**: pembuatan detail berjalan asinkron (`forEach` + `async` tanpa `await`).
Response bisa kembali **sebelum** detail tersimpan. Beri jeda singkat atau ulangi fetch bila
langsung memanggil `GET /barang/stock-opname/:id`.

#### `POST /barang/stock-opname-add-detail`

**Body**

```json
{
  "stockOpnameId": 3,
  "barangId": 15,
  "countQty": 40,
  "remark": "hitung ulang"
}
```

`countQty` = jumlah fisik. Server menyimpan `dbQty`, `selisih`, dan **langsung mengubah
`Barang.qty = countQty`**.

**Response `201`** — objek `DetailStockOpname`.

**Error**

| Status | message |
|---|---|
| 400 | `Barang ID is required and must be a valid number` |
| 404 | `Barang dengan ID x tidak di temukan` |
| 409 | `Barang dengan ID x 1 sudah ditambahkan ke stock opname` |
| 500 | `Internal Server Error` |

#### `PUT /barang/stock-opname-edit-detail/:id`

`:id` = id **DetailStockOpname** (bukan id SO).

```json
{ "barangId": 15, "countQty": 45, "remark": "koreksi" }
```

**Response `200`** — detail hasil update; `Barang.qty` ikut diset ke `countQty`.
`selisih` di sini = `dbQty - countQty` (kebalikan dari add-detail).

**Error**: `404` bila detail tidak ada.

#### `PUT /barang/stock-opname-close/:id`

`:id` = id SO.

**Response `200`** — SO dengan `status: "close"`.

**Error**

| Status | message |
|---|---|
| 404 | `Stock opname with ID x not found` |
| 400 | `Stock opname with ID x is not open` |
| 403 | `You are not authorized to close this stock opname` |

---

## 5. Modul Penjualan

**Semua endpoint modul ini butuh Auth** (guard di level controller).

### 5.1 `POST /penjualan`

Membuat transaksi penjualan — **endpoint utama halaman POS**.

**Body** — perhatikan nama field yang dibaca service (`id`, `quantity`, `hargaSatuan`, `subtotal`):

```json
{
  "items": [
    {
      "id": 15,
      "quantity": 2,
      "hargaSatuan": 3000,
      "subtotal": 6000
    }
  ],
  "total": 6000,
  "session": 1,
  "paymentType": "cash",
  "paymentRef": null,
  "bayar": 10000,
  "kembalian": 4000
}
```

| Field | Wajib | Default | Keterangan |
|---|---|---|---|
| `items[].id` | ya | – | **ID barang** (bukan `barangId`) |
| `items[].quantity` | ya | – | jumlah (bukan `jumlah`) |
| `items[].hargaSatuan` | ya | – | harga jual per unit saat transaksi |
| `items[].subtotal` | ya | – | `quantity * hargaSatuan`, **dihitung client** |
| `total` | ya | – | grand total, **dihitung client** |
| `session` | tidak | `1` | nomor sesi kasir |
| `paymentType` | tidak | `cash` | `cash` \| `debit` \| `transfer` |
| `paymentRef` | tidak | `null` | referensi pembayaran non-tunai |
| `bayar` | tidak | `0` | uang diterima |
| `kembalian` | tidak | `0` | kembalian, **dihitung client** |

`CreatePenjualanDto`/`ItemCreatePenjualanDto` di `penjualan.dto.ts` **tidak dipakai** (body bertipe `any`).

**Response `201`**

```json
{
  "message": "Penjualan created",
  "data": {
    "id": 501,
    "tanggal": "2026-12-06T04:28:52.515Z",
    "userId": 2,
    "total": "6000",
    "session": 1,
    "paymentType": "cash",
    "paymentRef": null,
    "bayar": "10000",
    "kembalian": "4000",
    "discountAmount": "0",
    "discountPercent": "0",
    "detailPenjualan": [
      {
        "id": 900,
        "penjualanId": 501,
        "barangId": 15,
        "jumlah": 2,
        "hargaSatuan": "3000",
        "hpp": "0",
        "subtotal": "6000"
      }
    ],
    "user": { "id": 2, "username": "kasir1", "role": "kasir", "password": "..." }
  }
}
```

Perilaku yang perlu diketahui:

- Validasi stok **tidak ada**; `Barang.qty` bisa negatif.
- Pengurangan stok, perhitungan `hpp`, dan update `Stok` berjalan **asinkron setelah** response
  (`then()` tanpa `await`). Beri jeda sebelum fetch ulang daftar barang.
- `discountAmount` / `discountPercent` selalu `0` (tidak dibaca dari body).
- `data.user` menyertakan `password` hash — jangan render mentah.

**Error**: `404` `Barang with id x not found` bila ada item dengan id tidak valid.

---

### 5.2 `GET /penjualan`

**Auth**: Auth.

Semua penjualan (tanpa filter/paginasi), include `detailPenjualan` + `user` penuh.
Bisa sangat besar — hindari di halaman list utama.

---

### 5.3 `GET /penjualan/:id`

**Auth**: Auth. `:id` integer.

Satu penjualan + `detailPenjualan` + `user`, atau `null`.

---

### 5.4 `GET /penjualan/transaksi-harian?tanggal=YYYY-MM-DD`

**Auth**: Auth. `tanggal` wajib. Batas hari dihitung UTC+7.

```json
[
  {
    "id": 501,
    "tanggal": "2026-12-06T03:10:00.000Z",
    "userId": 2,
    "total": "6000",
    "paymentType": "cash",
    "bayar": "10000",
    "kembalian": "4000",
    "detailPenjualan": [
      {
        "id": 900,
        "barangId": 15,
        "jumlah": 2,
        "hargaSatuan": "3000",
        "subtotal": "6000",
        "hpp": "5000",
        "barang": { "id": 15, "nama": "Indomie Goreng", "barcode": "..." }
      }
    ],
    "user": { "username": "kasir1" }
  }
]
```

Urut `tanggal` desc.

---

### 5.5 `GET /penjualan/bulanan/per-barang?bulan=YYYY-MM`

**Auth**: Auth. `bulan` wajib (contoh `2026-12`).

```json
[
  {
    "barangId": 15,
    "nama": "Indomie Goreng",
    "totalJumlah": 120,
    "totalSubtotal": "360000.00"
  }
]
```

`totalJumlah` number (hasil cast), `totalSubtotal` string Decimal. Urut `totalJumlah` desc.

---

### 5.6 `GET /penjualan/report/daily-items?date=YYYY-MM-DD`

**Auth**: Auth. `date` opsional — kosong/tidak valid berarti **hari ini**.

```json
[
  {
    "tanggal": "2026-12-06",
    "barangId": 15,
    "nama": "Indomie Goreng",
    "hargaSatuan": "3000",
    "jumlah": 120,
    "amount": "360000.00",
    "totalHpp": "300000.00"
  }
]
```

Dikelompokkan per `barangId` + `hargaSatuan`, urut `nama` asc.

---

### 5.7 `GET /penjualan/report/monthly-items?month=YYYY-MM`

**Auth**: Auth. `month` opsional — default bulan berjalan (WIB).

Bentuk sama dengan daily-items, tetapi `bulan` (`YYYY-MM`) menggantikan `tanggal`:

```json
[
  {
    "bulan": "2026-12",
    "barangId": 15,
    "nama": "Indomie Goreng",
    "hargaSatuan": "3000",
    "jumlah": 5400,
    "amount": "16200000.00",
    "totalHpp": "13500000.00"
  }
]
```

---

### 5.8 `GET /penjualan/report/daily-sales?date=YYYY-MM-DD`

**Auth**: Auth. `date` opsional (default hari ini).

```json
[{ "tanggal": "2026-12-06", "total": "475000.00" }]
```

Jika tidak ada transaksi → `[]` (bukan objek dengan total 0).

---

### 5.9 `GET /penjualan/last7days`

**Auth**: Auth. Untuk grafik 7 hari terakhir (termasuk hari ini, WIB).

```json
[
  { "date": "2026-11-30", "total": 1250000 },
  { "date": "2026-12-01", "total": 980000 }
]
```

`total` sudah **number**. Hari tanpa transaksi **tidak muncul** (tidak di-zero-fill).

---

### 5.10 `POST /penjualan/print/receipt`

**Auth**: Auth.

**Endpoint legacy/stub.** Body diabaikan, response selalu:

```json
{ "message": "Receipt generated", "data": { "harga": 10000 } }
```

Tidak benar-benar mencetak. Jangan dipakai untuk fitur cetak struk.

---

## 6. Modul Supplier

**Semua endpoint butuh Auth.**

Struktur `Supplier`: `id, nama, alamat?, telepon?, pic?, picPhone?, createdAt, updatedAt`.

### 6.1 `POST /supplier`

```json
{
  "nama": "PT. Sinar Jaya Abadi",
  "alamat": "Jl. Raya Industri No. 123, Jakarta",
  "telepon": "021-5551234",
  "pic": "Budi Santoso",
  "picPhone": "081234567890"
}
```

Hanya `nama` yang wajib secara logika. **Response `201`** — supplier baru.

---

### 6.2 `GET /supplier`

Array semua supplier, urut `createdAt` desc.

---

### 6.3 `GET /supplier/list`

| Nama | Default | Keterangan |
|---|---|---|
| `search` | – | cocok ke `nama`, `telepon`, `pic`, `picPhone` (`contains`) |
| `page` | `1` | |
| `limit` | `10` | |
| `supplierId` | – | hanya supplier yang memiliki penerimaan barang dengan ID tersebut |
| `barangId` | – | hanya supplier yang barangnya tercatat pada detail penerimaan |

`supplierId` dan `barangId` opsional, serta dapat digabung dengan `search`. Filter `barangId`
mencocokkan detail barang pada penerimaan (`penerimaan.some.detailPenerimaan.some.barangId`).
Jika keduanya diberikan, kedua kondisi harus cocok pada penerimaan yang sama.
Contoh: `GET /supplier/list?supplierId=1&barangId=12`.

```json
{
  "data": [
    { "id": 1, "nama": "PT. Sinar Jaya Abadi", "alamat": "...", "telepon": "...", "pic": "...", "picPhone": "..." }
  ],
  "total": 32,
  "page": 1,
  "limit": 10,
  "totalPages": 4
}
```

`page`/`limit` dari query string berupa **string**; service meng-`Number()`-nya tetapi `skip`
dihitung dari nilai yang belum di-cast. Kirim nilai valid agar hasil benar.

---

### 6.4 `GET /supplier/:id`

Supplier + relasi `order` (riwayat order), atau `404` bila tidak ada.

---

### 6.5 `PUT /supplier/:id`

Semua field opsional (`PartialType(CreateSupplierDto)`):

```json
{ "nama": "PT. Sinar Jaya Abadi (Baru)", "telepon": "021-5559999" }
```

**Response `200`** — supplier hasil update (`updatedAt` diisi server).

---

### 6.6 `DELETE /supplier/:id`

**Hard delete.** Gagal (error Prisma) jika supplier masih direferensikan
`Penerimaan` / `ReturBarang` / `Order`.

**Response `200`** — supplier yang dihapus.

---

## 7. Modul Penerimaan Barang

Mencatat barang masuk dari supplier. Menambah `Barang.qty` dan menghitung ulang `hpp`
(moving average). **Semua endpoint butuh Auth.**

Pembayaran penerimaan disimpan pada tabel `PembayaranPenerimaan` (relasi **satu-ke-banyak**),
sehingga satu penerimaan bisa dibayar bertahap. Demi kompatibilitas klien lama, response
tetap menyertakan field ringkasan `pembayaran`, `totalDibayar`, `sisaTagihan`,
`statusPembayaran`, `refPembayaran`, `tanggalPembayaran`, `remarkPembayaran`, `namaPembayar`.

| Field response | Arti |
| --- | --- |
| `pembayaran` / `totalDibayar` | Jumlah seluruh pembayaran (alias, tipe `Decimal`) |
| `sisaTagihan` | `total - totalDibayar`, minimum `0` |
| `statusPembayaran` | `null` bila belum ada tagihan & pembayaran, `Terhutang`, `Partial`, atau `Lunas` |
| `pembayaranList` | Array baris pembayaran mentah |
| `refPembayaran`, `tanggalPembayaran`, `remarkPembayaran`, `namaPembayar` | Diambil dari pembayaran terakhir |

Status header `open | terima | close | lunas | cancel | jatuh_tempo`. Status `lunas`
otomatis dipasang ketika total pembayaran `>= total` dan dikembalikan ke `open` bila
pembayaran dikurangi. Status `cancel` tidak pernah diubah otomatis.

### 7.1 `GET /penerimaan-barang?q=<kataKunci>`

`q` opsional — cocok ke `noReferensi`, `pengirim`, `remark`, `supplier.nama`. Urut `tanggal` desc.

```json
[
  {
    "id": 21,
    "tanggal": "2026-12-06T00:00:00.000Z",
    "userId": 1,
    "noReferensi": "0099/990009/0202",
    "supplierId": 1,
    "pengirim": "Budiman",
    "remark": "semua barang sesuai",
    "termin": "30 hari",
    "metode": "cash",
    "total": "150000.00",
    "status": "open",
    "pembayaran": "50000",
    "totalDibayar": "50000",
    "sisaTagihan": "100000",
    "statusPembayaran": "Partial",
    "refPembayaran": "PAY-2026-001",
    "tanggalPembayaran": "2026-12-10T00:00:00.000Z",
    "remarkPembayaran": "Dibayar melalui transfer",
    "namaPembayar": "Budi",
    "pembayaranList": [
      {
        "id": 7,
        "penerimaanId": 21,
        "jumlah": "50000",
        "tanggal": "2026-12-10T00:00:00.000Z",
        "metode": "transfer",
        "refPembayaran": "PAY-2026-001",
        "remark": "Dibayar melalui transfer",
        "userId": 1,
        "namaPembayar": "Budi"
      }
    ],
    "detailPenerimaan": [
      { "id": 40, "barangId": 15, "jumlah": 10, "hargaBeli": "15000", "subtotal": "150000", "batch": "BATCH-01", "expired": null }
    ],
    "user": { "id": 1, "username": "admin", "role": "admin" },
    "supplier": { "id": 1, "nama": "PT. Sinar Jaya Abadi" }
  }
]
```

### 7.2 `GET /penerimaan-barang/:id`

Detail penerimaan. `detailPenerimaan[].barang` hanya `{ nama, barcode }`; `user` **tidak**
disertakan; `supplier` penuh. Field ringkasan pembayaran sama seperti 7.1.

**Error**: `404` `Penerimaan barang dengan id x tidak ditemukan`

---

### 7.3 `POST /penerimaan-barang`

Seluruh proses (header, detail, mutasi stok, pembayaran) dijalankan dalam **satu transaksi**.

```json
{
  "tanggal": "2026-12-06",
  "noReferensi": "0099/990009/0202",
  "supplierId": 1,
  "orderNo": "ORD-001",
  "pengirim": "Budiman",
  "remark": "semua barang sesuai",
  "termin": "30 hari",
  "tanggalJatuhTempo": "2027-01-05",
  "biayaPengiriman": 10000,
  "biayaAdmin": 2500,
  "biayaLain": 0,
  "refTagihan": "INV-2026-001",
  "metode": "cash",
  "pembayaran": 50000,
  "refPembayaran": "PAY-2026-001",
  "tanggalPembayaran": "2026-12-10",
  "remarkPembayaran": "Dibayar melalui transfer",
  "namaPembayar": "Budi",
  "pembayaranList": [
    { "jumlah": 30000, "metode": "cash", "namaPembayar": "Budi" },
    { "jumlah": 20000, "metode": "transfer", "refPembayaran": "PAY-2026-002" }
  ],
  "details": [
    { "barangId": 15, "jumlah": 10, "hargaBeli": 15000, "batch": "BATCH-01", "expired": "2027-06-30" }
  ]
}
```

Aturan penting:

- `tanggal` wajib.
- `total` **tidak dikirim** — dihitung server dari `Σ subtotal`, dengan `subtotal = jumlah × hargaBeli`
  bila `subtotal` pada detail tidak diisi.
- **Pembayaran**: kirim `pembayaranList` (multi-pembayaran) **atau** field tunggal `pembayaran`
  beserta `refPembayaran`/`tanggalPembayaran`/`remarkPembayaran`/`namaPembayar`.
  Bila `pembayaranList` diisi, field tunggal diabaikan. Nilai `0`/`null` berarti tanpa pembayaran.
- `status` awal ditentukan otomatis:
  - `lunas` bila ada pembayaran dan `totalDibayar >= total`;
  - `close` bila termin bernilai `0` (mis. `"termin 0 hari"` atau `"0"`) **dan** salah satu
    terpenuhi: `metode === "cash"`, atau `refPembayaran` diisi bersama `pembayaran > 0`;
  - selain itu `open`. Field `status` eksplisit pada body akan diabaikan agar konsisten
    dengan nilai pembayaran.
- Setiap `pembayaran > 0` (field tunggal maupun `pembayaranList`) selalu dibuatkan baris
  `PembayaranPenerimaan`, termasuk saat termin `0` dengan `refPembayaran`; setelah baris
  pembayaran disimpan, status header disegarkan dari total pembayaran sebenarnya.
- `metode` default `'cash'`; `null` dipertahankan bila dikirim eksplisit.
- `orderId` **dipakai** bila dikirim; bila tidak, server mencari `Order` lewat
  `noReferensi = orderNo`. Bila tidak ketemu, `orderNo` ditambahkan ke `remark`.
- Tiap detail: `Barang.qty += jumlah` (atau `= jumlah` bila qty lama negatif),
  `hargaBeliTerakhir` di-update, `hpp` = `(qtyLama*hppLama + jumlah*hargaBeli) / (qtyLama+jumlah)`
  (atau `= hargaBeli` bila qty lama negatif).

**Response `201`** — penerimaan lengkap + `supplier` + ringkasan pembayaran (lihat 7.1).

**Error**: `404` `Barang dengan id x tidak ditemukan`

---

### 7.4 `PATCH /penerimaan-barang/:id`

Update **header saja** (detail dan stok tidak berubah). Semua field opsional, berjalan
dalam satu transaksi.

```json
{
  "tanggal": "2026-12-07",
  "noReferensi": "0099/990009/0203",
  "supplierId": 2,
  "pengirim": "Sujono",
  "remark": "revisi",
  "termin": "14 hari",
  "metode": "transfer",
  "tanggalJatuhTempo": "2026-12-21",
  "biayaPengiriman": 12000,
  "refTagihan": "INV-2026-002",
  "pembayaran": 75000,
  "refPembayaran": "PAY-2026-002",
  "tanggalPembayaran": "2026-12-20",
  "remarkPembayaran": "transfer BCA",
  "namaPembayar": "Budi"
}
```

`null` eksplisit mengosongkan field nullable.

Field pembayaran tunggal (`pembayaran` dan kawan-kawan) tetap didukung untuk kompatibilitas
dan akan disinkronkan ke tabel pembayaran: menghapus pembayaran bila `0`/`null`, meng-update
bila sudah ada satu baris, atau membuat baris baru. Bila penerimaan sudah punya **lebih dari
satu** pembayaran, kirim `409` — gunakan endpoint 7.6/7.7.

**Response `200`** — penerimaan + `supplier` + ringkasan pembayaran.

**Error**: `404` penerimaan tidak ditemukan · `409` pembayaran lebih dari satu

---

### 7.5 `POST /penerimaan-barang/add-detail`

Tambah **satu** baris detail ke penerimaan yang ada, sekaligus menambah stok dan total.
Berjalan dalam satu transaksi, lalu status pembayaran disegarkan.

```json
{
  "penerimaanId": 21,
  "barangId": 16,
  "jumlah": 5,
  "hargaBeli": 12000,
  "batch": "BATCH-02",
  "expired": "2027-03-31",
  "subtotal": 60000
}
```

`penerimaanId` wajib. `subtotal` opsional — bila tidak dikirim, server menghitung
`jumlah × hargaBeli`.

**Response `201`** — objek `DetailPenerimaan`.

**Error**: `404` bila penerimaan atau barang tidak ada.

---

### 7.6 `POST /penerimaan-barang/:id/pembayaran`

Menambah satu pembayaran pada penerimaan, lalu status header disegarkan
(`lunas` bila sudah tertutup penuh).

```json
{
  "jumlah": 25000,
  "tanggal": "2026-12-15",
  "metode": "transfer",
  "refPembayaran": "PAY-2026-003",
  "remark": "cicilan kedua",
  "namaPembayar": "Budi"
}
```

`jumlah` wajib. `tanggal` default sekarang, `metode` default `'cash'`, `userId` default
user pemanggil.

**Response `201`** — penerimaan + `supplier` + ringkasan pembayaran.

**Error**: `404` penerimaan tidak ditemukan

---

### 7.7 `DELETE /penerimaan-barang/:id/pembayaran/:pembayaranId`

Menghapus satu pembayaran. Bila total pembayaran turun di bawah `total` dan status
sebelumnya `lunas`, status dikembalikan ke `open`.

**Response `200`** — penerimaan + `supplier` + ringkasan pembayaran.

**Error**: `404` bila penerimaan atau pembayaran tidak ada / bukan milik penerimaan tersebut

---

## 8. Modul Retur Barang

Retur ke supplier — **mengurangi `Barang.qty`**. Semua endpoint butuh Auth.

### 8.1 `GET /retur-barang?q=<kataKunci>`

`q` opsional — cocok ke `noReferensi`, `remark`, `supplier.nama`. Urut `tanggal` desc.

```json
[
  {
    "id": 4,
    "tanggal": "2026-11-08T00:00:00.000Z",
    "userId": 1,
    "supplierId": 1,
    "noReferensi": "RET-2026-001",
    "remark": "Barang rusak saat diterima",
    "total": "30000.00",
    "detailReturBarang": [
      { "id": 7, "returBarangId": 4, "barangId": 15, "jumlah": 2, "hargaBeli": "15000", "subtotal": "30000" }
    ],
    "supplier": { "id": 1, "nama": "PT. Sinar Jaya Abadi" },
    "user": { "id": 1, "username": "admin" }
  }
]
```

### 8.2 `GET /retur-barang/:id`

Detail retur; `detailReturBarang[].barang` = `{ id, nama, barcode }`, `supplier` penuh,
`user` = `{ id, username }`.

**Error**: `404` `Retur barang dengan id x tidak ditemukan`

---

### 8.3 `POST /retur-barang`

```json
{
  "supplierId": 1,
  "tanggal": "2026-12-06",
  "noReferensi": "RET-2026-002",
  "remark": "Barang rusak",
  "details": [
    { "barangId": 15, "jumlah": 2, "hargaBeli": 15000 }
  ]
}
```

- `details` wajib minimal 1 item (`ArrayMinSize(1)`).
- `tanggal` opsional, default `now`.
- `supplierId` opsional/nullable.
- `total` dihitung server = `Σ(hargaBeli × jumlah)`.
- Stok dikurangi dalam transaksi; gagal bila stok kurang.

**Response `201`** — retur lengkap (detail + `barang`, `supplier`, `user`).

**Error**

| Status | message |
|---|---|
| 404 | `Supplier dengan id x tidak ditemukan` |
| 404 | `Barang dengan id x tidak ditemukan` |
| 400 | `Stok barang dengan id x tidak cukup untuk retur` |

---

### 8.4 `PATCH /retur-barang/:id`

Semua opsional. Bila `details` dikirim, seluruh detail **diganti**: stok lama dikembalikan dulu
lalu detail baru diproses.

```json
{
  "tanggal": "2026-12-07",
  "supplierId": 2,
  "noReferensi": "RET-2026-002B",
  "remark": "revisi",
  "details": [
    { "barangId": 15, "jumlah": 3, "hargaBeli": 15000 },
    { "barangId": 16, "jumlah": 1, "hargaBeli": 12000 }
  ]
}
```

**Response `200`** — retur hasil update (lengkap seperti `POST`).
Transaksi memakai isolation level `Serializable`.

---

### 8.5 `DELETE /retur-barang/:id`

Hapus retur **dan mengembalikan stok** (`Barang.qty += jumlah`). Hard delete.

**Response `200`** — retur yang dihapus.

---

## 9. Catatan Integrasi untuk Frontend

### 9.1 Pola pemanggilan yang disarankan

```ts
const API_BASE = 'http://localhost:3000'

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  })

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const msg = Array.isArray(body?.message)
      ? body.message.join(', ')
      : (body?.message ?? `HTTP ${res.status}`)
    throw new Error(msg)
  }

  const text = await res.text()
  return (text ? JSON.parse(text) : null) as T
}
```

### 9.2 Konversi `Decimal` (string) ke number

```ts
const num = (v: string | number | null | undefined): number =>
  v == null ? 0 : Number(v)

const rupiah = (v: string | number | null | undefined): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(num(v))
```

### 9.3 Perbedaan tipe paginasi antar modul

| Modul | Parameter | Bentuk response |
|---|---|---|
| `/barang/list`, `/barang/search` | `key`, `page`, `num` | `{ data, total, page, num, totalPages }` |
| `/supplier/list` | `search`, `page`, `limit`, `supplierId`, `barangId` | `{ data, total, page, limit, totalPages }` |
| lainnya | – | array polos (tanpa paginasi) |

Jangan asumsikan nama parameter sama antar modul.

### 9.4 Perbedaan makna "hapus"

| Endpoint | Jenis | Efek |
|---|---|---|
| `DELETE /barang/:id` | soft | `inactive = true`, data tetap ada |
| `DELETE /supplier/:id` | hard | baris dihapus, gagal jika masih dipakai |
| `DELETE /retur-barang/:id` | hard | baris dihapus + stok dikembalikan |

### 9.5 Jebakan yang mudah terlewat

1. `confrimNewPassword` (bukan `confirmNewPassword`) di `POST /user/change-password`.
2. `POST /penjualan` memakai `items[].id` dan `items[].quantity`, bukan `barangId`/`jumlah`.
3. `total`, `bayar`, `kembalian`, `subtotal` dikirim **dari client** pada penjualan — server tidak menghitung.
4. `GET /barang/:id` mengembalikan `null` (bukan 404) untuk id tidak ada/nonaktif.
5. `POST /barang/stock-opname` tidak menunggu detail selesai dibuat.
6. `POST /penjualan` mengubah stok secara asinkron setelah response.
7. `POST /penjualan/print/receipt` adalah stub dan tidak mencetak apa pun.
8. Response `PATCH /user/:id/role` dan `POST /penjualan` menyertakan hash `password` user — jangan render mentah.
9. `GET /penjualan` mengembalikan seluruh riwayat tanpa paginasi; gunakan endpoint laporan/harian.
10. Role `owner`, `finance`, `user` belum dipakai untuk otorisasi di endpoint mana pun.
11. `POST /penerimaan-barang` dan `PATCH /penerimaan-barang/:id` **tidak** memasang `ValidationPipe`, sehingga validasi `class-validator` pada DTO (termasuk `pembayaranList`) tidak aktif di endpoint tersebut. Gunakan `POST /penerimaan-barang/:id/pembayaran` untuk menambah pembayaran dengan validasi penuh.
12. Status `lunas` pada `Penerimaan` dipasang/otomatis dikembalikan ke `open` berdasarkan total pembayaran di tabel `PembayaranPenerimaan`; field `status` eksplisit pada body `POST /penerimaan-barang` **diabaikan** oleh service.
