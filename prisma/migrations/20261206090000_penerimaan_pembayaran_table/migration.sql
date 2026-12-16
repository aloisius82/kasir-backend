-- CreateTable
CREATE TABLE `PembayaranPenerimaan` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `penerimaanId` INTEGER NOT NULL,
    `jumlah` DECIMAL(65, 30) NOT NULL,
    `tanggal` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `metode` VARCHAR(191) NULL DEFAULT 'cash',
    `refPembayaran` VARCHAR(191) NULL,
    `remark` VARCHAR(191) NULL,
    `userId` INTEGER NULL,
    `namaPembayar` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PembayaranPenerimaan_penerimaanId_fkey`(`penerimaanId`),
    INDEX `PembayaranPenerimaan_userId_fkey`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `PembayaranPenerimaan` ADD CONSTRAINT `PembayaranPenerimaan_penerimaanId_fkey` FOREIGN KEY (`penerimaanId`) REFERENCES `Penerimaan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PembayaranPenerimaan` ADD CONSTRAINT `PembayaranPenerimaan_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- DataMigration: pindahkan pembayaran lama (kolom flat) ke tabel baru
INSERT INTO `PembayaranPenerimaan` (
    `penerimaanId`,
    `jumlah`,
    `tanggal`,
    `metode`,
    `refPembayaran`,
    `remark`,
    `userId`,
    `namaPembayar`,
    `createdAt`,
    `updatedAt`
)
SELECT
    `id`,
    `pembayaran`,
    COALESCE(`tanggalPembayaran`, `tanggal`),
    `metode`,
    `refPembayaran`,
    `remarkPembayaran`,
    `userIdPembayar`,
    `namaPembayar`,
    `createdAt`,
    `updatedAt`
FROM `Penerimaan`
WHERE `pembayaran` IS NOT NULL
  AND `pembayaran` > 0;

-- AlterTable: tambahkan nilai `lunas` ke enum lebih dulu agar UPDATE di bawah tidak
-- ditolak database yang masih memakai nilai lama (`terbayar`/`paid`)
ALTER TABLE `Penerimaan`
    MODIFY `status` ENUM('open', 'terima', 'close', 'lunas', 'terbayar', 'cancel', 'jatuh_tempo', 'paid') NOT NULL;

-- Normalisasi status lama (`terbayar`/`paid`) ke `lunas`
UPDATE `Penerimaan` SET `status` = 'lunas' WHERE `status` IN ('terbayar', 'paid');

-- AlterTable: rapikan enum StatusPenerimaan
ALTER TABLE `Penerimaan`
    MODIFY `status` ENUM('open', 'terima', 'close', 'lunas', 'cancel', 'jatuh_tempo') NOT NULL;

-- AlterTable: hapus kolom pembayaran yang sudah dipindahkan
ALTER TABLE `Penerimaan` DROP FOREIGN KEY `Penerimaan_userIdPembayar_fkey`;

ALTER TABLE `Penerimaan` DROP INDEX `Penerimaan_userIdPembayar_fkey`;

ALTER TABLE `Penerimaan`
    DROP COLUMN `userIdPembayar`,
    DROP COLUMN `namaPembayar`,
    DROP COLUMN `pembayaran`,
    DROP COLUMN `refPembayaran`,
    DROP COLUMN `tanggalPembayaran`,
    DROP COLUMN `statusPembayaran`,
    DROP COLUMN `remarkPembayaran`;
