-- AlterTable
ALTER TABLE `bankreconciliation` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `committee` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `committeedesignation` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `contribution` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `event` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `eventregistration` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `financecategory` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `forumreply` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `forumthread` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `meeting` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `meetingattachment` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `membercategory` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `memberfee` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `notice` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `noticeattachment` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `orguser` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `poll` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `subscriptionpayment` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `transaction` ADD COLUMN `deactivatedAt` DATETIME(3) NULL;

