-- Income and expense sub categories (Settings > Master Data), optional on every entry
CREATE TABLE `financesubcategory` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orgId` INTEGER NOT NULL,
    `categoryId` INTEGER NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `deactivatedAt` DATETIME(3) NULL,

    INDEX `financesubcategory_orgId_idx`(`orgId`),
    UNIQUE INDEX `financesubcategory_categoryId_name_key`(`categoryId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `financesubcategory` ADD CONSTRAINT `financesubcategory_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `financecategory`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- The member an income entry came from (empty = someone else)
ALTER TABLE `transaction` ADD COLUMN `memberId` INTEGER NULL,
    ADD COLUMN `subCategoryId` INTEGER NULL;

ALTER TABLE `transaction` ADD CONSTRAINT `transaction_subCategoryId_fkey` FOREIGN KEY (`subCategoryId`) REFERENCES `financesubcategory`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `transaction` ADD CONSTRAINT `transaction_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Income added automatically so far: take the member from the fee, contribution or registration it belongs to
UPDATE `transaction` t JOIN `memberfee` f ON f.`id` = t.`sourceId` AND f.`orgId` = t.`orgId` SET t.`memberId` = f.`memberId` WHERE t.`source` = 'MEMBERSHIP_FEE';
UPDATE `transaction` t JOIN `contribution` c ON c.`id` = t.`sourceId` AND c.`orgId` = t.`orgId` SET t.`memberId` = c.`memberId` WHERE t.`source` = 'CONTRIBUTION';
UPDATE `transaction` t JOIN `eventregistration` r ON r.`id` = t.`sourceId` AND r.`orgId` = t.`orgId` SET t.`memberId` = r.`memberId` WHERE t.`source` = 'EVENT';
