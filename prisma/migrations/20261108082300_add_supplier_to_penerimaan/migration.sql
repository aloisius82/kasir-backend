ALTER TABLE `Penerimaan`
    ADD COLUMN `supplierId` INTEGER NULL,
    ADD INDEX `Penerimaan_supplierId_fkey`(`supplierId`),
    ADD CONSTRAINT `Penerimaan_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `Supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
