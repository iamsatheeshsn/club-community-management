-- Payment modes become a list each club manages (Settings > Master Data)
CREATE TABLE `paymentmode` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orgId` INTEGER NOT NULL,
    `code` VARCHAR(20) NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `account` ENUM('BANK', 'CASH') NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 100,
    `deactivatedAt` DATETIME(3) NULL,

    UNIQUE INDEX `paymentmode_orgId_code_key`(`orgId`, `code`),
    UNIQUE INDEX `paymentmode_orgId_name_key`(`orgId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `paymentmode` ADD CONSTRAINT `paymentmode_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- The five modes used so far, for every club
INSERT INTO `paymentmode` (`orgId`, `code`, `name`, `account`, `sortOrder`) SELECT `id`, 'CASH', 'Cash', 'CASH', 10 FROM `organization`;
INSERT INTO `paymentmode` (`orgId`, `code`, `name`, `account`, `sortOrder`) SELECT `id`, 'UPI', 'UPI', 'BANK', 20 FROM `organization`;
INSERT INTO `paymentmode` (`orgId`, `code`, `name`, `account`, `sortOrder`) SELECT `id`, 'GPAY', 'GPay', 'BANK', 30 FROM `organization`;
INSERT INTO `paymentmode` (`orgId`, `code`, `name`, `account`, `sortOrder`) SELECT `id`, 'BANK', 'Bank Transfer', 'BANK', 40 FROM `organization`;
INSERT INTO `paymentmode` (`orgId`, `code`, `name`, `account`, `sortOrder`) SELECT `id`, 'CHEQUE', 'Cheque', 'BANK', 50 FROM `organization`;

-- Payments keep the code they have; the columns now accept the codes of added modes too
ALTER TABLE `transaction` MODIFY `mode` VARCHAR(20) NOT NULL;
ALTER TABLE `memberfee` MODIFY `mode` VARCHAR(20) NULL;
ALTER TABLE `contribution` MODIFY `mode` VARCHAR(20) NULL;
ALTER TABLE `eventregistration` MODIFY `mode` VARCHAR(20) NULL;
