-- Who opened what in the member app (NEW badges)
CREATE TABLE `contentview` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `memberId` INTEGER NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `refId` INTEGER NOT NULL,
    `viewedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `contentview_memberId_kind_refId_key`(`memberId`, `kind`, `refId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `contentview` ADD CONSTRAINT `contentview_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing members start from now, so old content is not shown as new. The app stores times in UTC.
ALTER TABLE `member` ADD COLUMN `newContentSince` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);
UPDATE `member` SET `newContentSince` = UTC_TIMESTAMP(3);

ALTER TABLE `notice` ADD COLUMN `publishedAt` DATETIME(3) NULL;
UPDATE `notice` SET `publishedAt` = `createdAt` WHERE `status` = 'PUBLISHED';
ALTER TABLE `poll` ADD COLUMN `publishedAt` DATETIME(3) NULL;
UPDATE `poll` SET `publishedAt` = `createdAt` WHERE `status` = 'PUBLISHED';
