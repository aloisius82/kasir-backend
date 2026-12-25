-- AlterTable
ALTER TABLE `Kategori` ADD COLUMN `parentId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `Kategori_parentId_idx` ON `Kategori`(`parentId`);

-- AddForeignKey
ALTER TABLE `Kategori` ADD CONSTRAINT `Kategori_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `Kategori`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
