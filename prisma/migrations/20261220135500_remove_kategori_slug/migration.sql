-- DropIndex
DROP INDEX `Kategori_slug_key` ON `Kategori`;

-- AlterTable
ALTER TABLE `Kategori` DROP COLUMN `slug`;
