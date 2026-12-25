-- AlterTable
ALTER TABLE `Kategori` ADD COLUMN `isActive` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `kode` VARCHAR(191) NULL,
    ADD COLUMN `sortOrder` INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX `Kategori_kode_key` ON `Kategori`(`kode`);

-- DropForeignKey
ALTER TABLE `ReturBarang` DROP FOREIGN KEY `ReturBarang_supplierId_fkey`;

-- AddForeignKey
ALTER TABLE `ReturBarang` ADD CONSTRAINT `ReturBarang_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
