CREATE TABLE `ReturBarang` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tanggal` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `userId` INTEGER NOT NULL,
    `supplierId` INTEGER NOT NULL,
    `total` DECIMAL(65, 30) NOT NULL,
    `noReferensi` VARCHAR(191) NULL,
    `remark` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `DetailReturBarang` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `returBarangId` INTEGER NOT NULL,
    `barangId` INTEGER NOT NULL,
    `jumlah` INTEGER NOT NULL,
    `hargaBeli` DECIMAL(65, 30) NOT NULL,
    `subtotal` DECIMAL(65, 30) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE INDEX `ReturBarang_supplierId_fkey` ON `ReturBarang`(`supplierId`);
CREATE INDEX `ReturBarang_userId_fkey` ON `ReturBarang`(`userId`);
CREATE INDEX `DetailReturBarang_barangId_fkey` ON `DetailReturBarang`(`barangId`);
CREATE INDEX `DetailReturBarang_returBarangId_fkey` ON `DetailReturBarang`(`returBarangId`);

ALTER TABLE `ReturBarang` ADD CONSTRAINT `ReturBarang_supplierId_fkey`
    FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ReturBarang` ADD CONSTRAINT `ReturBarang_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `DetailReturBarang` ADD CONSTRAINT `DetailReturBarang_barangId_fkey`
    FOREIGN KEY (`barangId`) REFERENCES `Barang`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `DetailReturBarang` ADD CONSTRAINT `DetailReturBarang_returBarangId_fkey`
    FOREIGN KEY (`returBarangId`) REFERENCES `ReturBarang`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
