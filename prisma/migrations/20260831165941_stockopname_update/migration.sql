-- AlterTable
ALTER TABLE `Penjualan` ADD COLUMN `bayar` DECIMAL(65, 30) NULL,
    ADD COLUMN `kembalian` DECIMAL(65, 30) NULL,
    ADD COLUMN `remark` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `StockOpname` ADD COLUMN `status` ENUM('open', 'deleted', 'close', 'cancel', 'validate') NOT NULL DEFAULT 'open';
