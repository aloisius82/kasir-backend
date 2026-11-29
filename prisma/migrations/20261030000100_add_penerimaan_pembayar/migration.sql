ALTER TABLE `Penerimaan`
    ADD COLUMN `userIdPembayar` INTEGER NULL,
    ADD COLUMN `namaPembayar` VARCHAR(191) NULL,
    ADD INDEX `Penerimaan_userIdPembayar_fkey`(`userIdPembayar`),
    ADD CONSTRAINT `Penerimaan_userIdPembayar_fkey` FOREIGN KEY (`userIdPembayar`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
