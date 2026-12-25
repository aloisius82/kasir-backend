-- AlterTable
ALTER TABLE `Kategori` ADD COLUMN `slug` VARCHAR(191) NULL;

-- Populate existing slugs
UPDATE `Kategori`
SET `slug` = LOWER(TRIM(REPLACE(REPLACE(REPLACE(`nama`, ' ', '-'), '/', '-'), '&', 'and')));

UPDATE `Kategori`
SET `slug` = CONCAT('kategori-', `id`)
WHERE `slug` IS NULL OR `slug` = '';

UPDATE `Kategori` AS `k`
JOIN (
    SELECT `slug`
    FROM `Kategori`
    GROUP BY `slug`
    HAVING COUNT(*) > 1
) AS `duplicates` ON `duplicates`.`slug` = `k`.`slug`
SET `k`.`slug` = CONCAT(`k`.`slug`, '-', `k`.`id`);

-- AlterTable
ALTER TABLE `Kategori` MODIFY `slug` VARCHAR(191) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `Kategori_slug_key` ON `Kategori`(`slug`);
