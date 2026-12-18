-- Payment statuses are now only Paid / Not Paid.
-- Membership fees and contributions: PENDING becomes UNPAID ("Not Paid").
ALTER TABLE `MemberFee` MODIFY `status` ENUM('PENDING', 'UNPAID', 'PAID') NOT NULL DEFAULT 'PENDING';
UPDATE `MemberFee` SET `status` = 'UNPAID' WHERE `status` = 'PENDING';
ALTER TABLE `MemberFee` MODIFY `status` ENUM('UNPAID', 'PAID') NOT NULL DEFAULT 'UNPAID';

ALTER TABLE `Contribution` MODIFY `status` ENUM('PENDING', 'UNPAID', 'PAID') NOT NULL DEFAULT 'PENDING';
UPDATE `Contribution` SET `status` = 'UNPAID' WHERE `status` = 'PENDING';
ALTER TABLE `Contribution` MODIFY `status` ENUM('UNPAID', 'PAID') NOT NULL DEFAULT 'UNPAID';

-- Event registrations waiting for a screenshot check become UNPAID; the screenshot (proofFileId) is kept.
UPDATE `EventRegistration` SET `paymentStatus` = 'UNPAID' WHERE `paymentStatus` = 'PENDING_VERIFICATION';
ALTER TABLE `EventRegistration` MODIFY `paymentStatus` ENUM('UNPAID', 'PAID') NOT NULL DEFAULT 'UNPAID';

-- Admin users: mobile number and feature permissions (NULL = full access).
ALTER TABLE `OrgUser` ADD COLUMN `mobile` VARCHAR(20) NULL,
    ADD COLUMN `permissions` JSON NULL;

-- The old fixed roles become equivalent permission sets (they could view everything except admin users).
UPDATE `OrgUser` SET `permissions` = '{"members":["view"],"fees":["view","create","edit","delete"],"committees":["view"],"notices":["view"],"events":["view"],"registrations":["view","create","edit","delete"],"meetings":["view"],"finance":["view","create","edit","delete"],"bank":["view","create","edit","delete"],"reports":["view"],"masterdata":["view"],"settings":["view"]}' WHERE `role` = 'TREASURER';
UPDATE `OrgUser` SET `permissions` = '{"members":["view","create","edit","delete"],"fees":["view"],"committees":["view","create","edit","delete"],"notices":["view","create","edit","delete"],"events":["view","create","edit","delete"],"registrations":["view"],"meetings":["view","create","edit","delete"],"finance":["view"],"bank":["view"],"reports":["view"],"masterdata":["view"],"settings":["view"]}' WHERE `role` = 'SECRETARY';
UPDATE `OrgUser` SET `permissions` = '{"members":["view"],"fees":["view"],"committees":["view"],"notices":["view"],"events":["view"],"registrations":["view"],"meetings":["view"],"finance":["view"],"bank":["view"],"reports":["view"],"masterdata":["view"],"settings":["view"]}' WHERE `role` = 'VIEWER';

-- Master data: committee designations.
CREATE TABLE `CommitteeDesignation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orgId` INTEGER NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 100,

    UNIQUE INDEX `CommitteeDesignation_orgId_name_key`(`orgId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CommitteeDesignation` ADD CONSTRAINT `CommitteeDesignation_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Standard designations for every organization, then any designation already in use.
INSERT IGNORE INTO `CommitteeDesignation` (`orgId`, `name`, `sortOrder`)
SELECT o.`id`, d.`name`, d.`sortOrder` FROM `Organization` o
CROSS JOIN (
    SELECT 'President' AS `name`, 10 AS `sortOrder` UNION ALL SELECT 'Chairman', 20 UNION ALL SELECT 'Vice President', 30
    UNION ALL SELECT 'Secretary', 40 UNION ALL SELECT 'Joint Secretary', 50 UNION ALL SELECT 'Treasurer', 60
    UNION ALL SELECT 'Committee Member', 90
) d;

INSERT IGNORE INTO `CommitteeDesignation` (`orgId`, `name`, `sortOrder`)
SELECT DISTINCT c.`orgId`, cm.`designation`, 100 FROM `CommitteeMember` cm JOIN `Committee` c ON c.`id` = cm.`committeeId`;
