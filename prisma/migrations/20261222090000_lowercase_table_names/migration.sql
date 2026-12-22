-- Lowercase table names, the same on every server. MySQL on Windows (XAMPP) already stores them in lowercase,
-- MySQL on Linux keeps the case they were created with. Each rename runs only where the capitalised table exists,
-- so this does nothing on databases that are already lowercase.

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'SuperAdmin'), 'RENAME TABLE `SuperAdmin` TO `superadmin`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Organization'), 'RENAME TABLE `Organization` TO `organization`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'SubscriptionPayment'), 'RENAME TABLE `SubscriptionPayment` TO `subscriptionpayment`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'OrgUser'), 'RENAME TABLE `OrgUser` TO `orguser`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'MemberCategory'), 'RENAME TABLE `MemberCategory` TO `membercategory`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Member'), 'RENAME TABLE `Member` TO `member`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'FileAsset'), 'RENAME TABLE `FileAsset` TO `fileasset`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Activity'), 'RENAME TABLE `Activity` TO `activity`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Notice'), 'RENAME TABLE `Notice` TO `notice`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'NoticeAttachment'), 'RENAME TABLE `NoticeAttachment` TO `noticeattachment`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'FinanceCategory'), 'RENAME TABLE `FinanceCategory` TO `financecategory`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'OpeningBalance'), 'RENAME TABLE `OpeningBalance` TO `openingbalance`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Transaction'), 'RENAME TABLE `Transaction` TO `transaction`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'FeePlan'), 'RENAME TABLE `FeePlan` TO `feeplan`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'MemberFee'), 'RENAME TABLE `MemberFee` TO `memberfee`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Contribution'), 'RENAME TABLE `Contribution` TO `contribution`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Committee'), 'RENAME TABLE `Committee` TO `committee`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'CommitteeDesignation'), 'RENAME TABLE `CommitteeDesignation` TO `committeedesignation`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'CommitteeMember'), 'RENAME TABLE `CommitteeMember` TO `committeemember`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Meeting'), 'RENAME TABLE `Meeting` TO `meeting`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'AgendaItem'), 'RENAME TABLE `AgendaItem` TO `agendaitem`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'MeetingInvitee'), 'RENAME TABLE `MeetingInvitee` TO `meetinginvitee`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'MeetingAttachment'), 'RENAME TABLE `MeetingAttachment` TO `meetingattachment`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Event'), 'RENAME TABLE `Event` TO `event`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'EventRegistration'), 'RENAME TABLE `EventRegistration` TO `eventregistration`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'PushSubscription'), 'RENAME TABLE `PushSubscription` TO `pushsubscription`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'BankReconciliation'), 'RENAME TABLE `BankReconciliation` TO `bankreconciliation`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'Poll'), 'RENAME TABLE `Poll` TO `poll`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'PollOption'), 'RENAME TABLE `PollOption` TO `polloption`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'PollVote'), 'RENAME TABLE `PollVote` TO `pollvote`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'ForumThread'), 'RENAME TABLE `ForumThread` TO `forumthread`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'ForumReply'), 'RENAME TABLE `ForumReply` TO `forumreply`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'ForumImage'), 'RENAME TABLE `ForumImage` TO `forumimage`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @s := IF(EXISTS(SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND BINARY table_name = 'ForumLike'), 'RENAME TABLE `ForumLike` TO `forumlike`', 'DO 0');
PREPARE stmt FROM @s;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Index and foreign key names follow the lowercase table names (Prisma's naming convention).
-- DropForeignKey
ALTER TABLE `activity` DROP FOREIGN KEY `Activity_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `agendaitem` DROP FOREIGN KEY `AgendaItem_meetingId_fkey`;

-- DropForeignKey
ALTER TABLE `bankreconciliation` DROP FOREIGN KEY `BankReconciliation_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `committee` DROP FOREIGN KEY `Committee_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `committeedesignation` DROP FOREIGN KEY `CommitteeDesignation_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `committeemember` DROP FOREIGN KEY `CommitteeMember_committeeId_fkey`;

-- DropForeignKey
ALTER TABLE `committeemember` DROP FOREIGN KEY `CommitteeMember_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `contribution` DROP FOREIGN KEY `Contribution_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `contribution` DROP FOREIGN KEY `Contribution_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `event` DROP FOREIGN KEY `Event_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `eventregistration` DROP FOREIGN KEY `EventRegistration_eventId_fkey`;

-- DropForeignKey
ALTER TABLE `eventregistration` DROP FOREIGN KEY `EventRegistration_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `feeplan` DROP FOREIGN KEY `FeePlan_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `fileasset` DROP FOREIGN KEY `FileAsset_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `financecategory` DROP FOREIGN KEY `FinanceCategory_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `forumimage` DROP FOREIGN KEY `ForumImage_threadId_fkey`;

-- DropForeignKey
ALTER TABLE `forumlike` DROP FOREIGN KEY `ForumLike_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `forumlike` DROP FOREIGN KEY `ForumLike_threadId_fkey`;

-- DropForeignKey
ALTER TABLE `forumreply` DROP FOREIGN KEY `ForumReply_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `forumreply` DROP FOREIGN KEY `ForumReply_threadId_fkey`;

-- DropForeignKey
ALTER TABLE `forumthread` DROP FOREIGN KEY `ForumThread_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `forumthread` DROP FOREIGN KEY `ForumThread_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `meeting` DROP FOREIGN KEY `Meeting_committeeId_fkey`;

-- DropForeignKey
ALTER TABLE `meeting` DROP FOREIGN KEY `Meeting_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `meetingattachment` DROP FOREIGN KEY `MeetingAttachment_meetingId_fkey`;

-- DropForeignKey
ALTER TABLE `meetinginvitee` DROP FOREIGN KEY `MeetingInvitee_meetingId_fkey`;

-- DropForeignKey
ALTER TABLE `meetinginvitee` DROP FOREIGN KEY `MeetingInvitee_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `member` DROP FOREIGN KEY `Member_categoryId_fkey`;

-- DropForeignKey
ALTER TABLE `member` DROP FOREIGN KEY `Member_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `membercategory` DROP FOREIGN KEY `MemberCategory_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `memberfee` DROP FOREIGN KEY `MemberFee_feePlanId_fkey`;

-- DropForeignKey
ALTER TABLE `memberfee` DROP FOREIGN KEY `MemberFee_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `memberfee` DROP FOREIGN KEY `MemberFee_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `notice` DROP FOREIGN KEY `Notice_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `noticeattachment` DROP FOREIGN KEY `NoticeAttachment_noticeId_fkey`;

-- DropForeignKey
ALTER TABLE `openingbalance` DROP FOREIGN KEY `OpeningBalance_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `orguser` DROP FOREIGN KEY `OrgUser_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `poll` DROP FOREIGN KEY `Poll_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `polloption` DROP FOREIGN KEY `PollOption_pollId_fkey`;

-- DropForeignKey
ALTER TABLE `pollvote` DROP FOREIGN KEY `PollVote_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `pollvote` DROP FOREIGN KEY `PollVote_optionId_fkey`;

-- DropForeignKey
ALTER TABLE `pollvote` DROP FOREIGN KEY `PollVote_pollId_fkey`;

-- DropForeignKey
ALTER TABLE `pushsubscription` DROP FOREIGN KEY `PushSubscription_memberId_fkey`;

-- DropForeignKey
ALTER TABLE `pushsubscription` DROP FOREIGN KEY `PushSubscription_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `subscriptionpayment` DROP FOREIGN KEY `SubscriptionPayment_orgId_fkey`;

-- DropForeignKey
ALTER TABLE `transaction` DROP FOREIGN KEY `Transaction_categoryId_fkey`;

-- DropForeignKey
ALTER TABLE `transaction` DROP FOREIGN KEY `Transaction_orgId_fkey`;

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Activity_orgId_createdAt_idx` ON `activity`;
CREATE INDEX `activity_orgId_createdAt_idx` ON `activity`(`orgId`, `createdAt`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `BankReconciliation_orgId_createdAt_idx` ON `bankreconciliation`;
CREATE INDEX `bankreconciliation_orgId_createdAt_idx` ON `bankreconciliation`(`orgId`, `createdAt`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `CommitteeDesignation_orgId_name_key` ON `committeedesignation`;
CREATE UNIQUE INDEX `committeedesignation_orgId_name_key` ON `committeedesignation`(`orgId`, `name`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `CommitteeMember_committeeId_memberId_key` ON `committeemember`;
CREATE UNIQUE INDEX `committeemember_committeeId_memberId_key` ON `committeemember`(`committeeId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Contribution_orgId_idx` ON `contribution`;
CREATE INDEX `contribution_orgId_idx` ON `contribution`(`orgId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Event_orgId_fromDate_idx` ON `event`;
CREATE INDEX `event_orgId_fromDate_idx` ON `event`(`orgId`, `fromDate`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `EventRegistration_eventId_memberId_key` ON `eventregistration`;
CREATE UNIQUE INDEX `eventregistration_eventId_memberId_key` ON `eventregistration`(`eventId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `EventRegistration_orgId_idx` ON `eventregistration`;
CREATE INDEX `eventregistration_orgId_idx` ON `eventregistration`(`orgId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `FileAsset_orgId_idx` ON `fileasset`;
CREATE INDEX `fileasset_orgId_idx` ON `fileasset`(`orgId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `FinanceCategory_orgId_type_name_key` ON `financecategory`;
CREATE UNIQUE INDEX `financecategory_orgId_type_name_key` ON `financecategory`(`orgId`, `type`, `name`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `ForumImage_threadId_idx` ON `forumimage`;
CREATE INDEX `forumimage_threadId_idx` ON `forumimage`(`threadId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `ForumLike_threadId_memberId_key` ON `forumlike`;
CREATE UNIQUE INDEX `forumlike_threadId_memberId_key` ON `forumlike`(`threadId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `ForumReply_threadId_createdAt_idx` ON `forumreply`;
CREATE INDEX `forumreply_threadId_createdAt_idx` ON `forumreply`(`threadId`, `createdAt`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `ForumThread_orgId_lastPostAt_idx` ON `forumthread`;
CREATE INDEX `forumthread_orgId_lastPostAt_idx` ON `forumthread`(`orgId`, `lastPostAt`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Meeting_orgId_date_idx` ON `meeting`;
CREATE INDEX `meeting_orgId_date_idx` ON `meeting`(`orgId`, `date`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `MeetingInvitee_meetingId_memberId_key` ON `meetinginvitee`;
CREATE UNIQUE INDEX `meetinginvitee_meetingId_memberId_key` ON `meetinginvitee`(`meetingId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Member_orgId_membershipCode_key` ON `member`;
CREATE UNIQUE INDEX `member_orgId_membershipCode_key` ON `member`(`orgId`, `membershipCode`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Member_orgId_mobile_key` ON `member`;
CREATE UNIQUE INDEX `member_orgId_mobile_key` ON `member`(`orgId`, `mobile`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Member_orgId_status_idx` ON `member`;
CREATE INDEX `member_orgId_status_idx` ON `member`(`orgId`, `status`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `MemberCategory_orgId_name_key` ON `membercategory`;
CREATE UNIQUE INDEX `membercategory_orgId_name_key` ON `membercategory`(`orgId`, `name`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `MemberFee_memberId_feePlanId_key` ON `memberfee`;
CREATE UNIQUE INDEX `memberfee_memberId_feePlanId_key` ON `memberfee`(`memberId`, `feePlanId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `MemberFee_orgId_status_idx` ON `memberfee`;
CREATE INDEX `memberfee_orgId_status_idx` ON `memberfee`(`orgId`, `status`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Notice_orgId_status_idx` ON `notice`;
CREATE INDEX `notice_orgId_status_idx` ON `notice`(`orgId`, `status`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `OpeningBalance_orgId_fyStart_key` ON `openingbalance`;
CREATE UNIQUE INDEX `openingbalance_orgId_fyStart_key` ON `openingbalance`(`orgId`, `fyStart`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Organization_slug_key` ON `organization`;
CREATE UNIQUE INDEX `organization_slug_key` ON `organization`(`slug`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `OrgUser_orgId_username_key` ON `orguser`;
CREATE UNIQUE INDEX `orguser_orgId_username_key` ON `orguser`(`orgId`, `username`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Poll_orgId_status_idx` ON `poll`;
CREATE INDEX `poll_orgId_status_idx` ON `poll`(`orgId`, `status`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `PollOption_pollId_idx` ON `polloption`;
CREATE INDEX `polloption_pollId_idx` ON `polloption`(`pollId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `PollVote_optionId_memberId_key` ON `pollvote`;
CREATE UNIQUE INDEX `pollvote_optionId_memberId_key` ON `pollvote`(`optionId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `PollVote_pollId_memberId_idx` ON `pollvote`;
CREATE INDEX `pollvote_pollId_memberId_idx` ON `pollvote`(`pollId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `PushSubscription_endpoint_key` ON `pushsubscription`;
CREATE UNIQUE INDEX `pushsubscription_endpoint_key` ON `pushsubscription`(`endpoint`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `PushSubscription_orgId_memberId_idx` ON `pushsubscription`;
CREATE INDEX `pushsubscription_orgId_memberId_idx` ON `pushsubscription`(`orgId`, `memberId`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `SubscriptionPayment_orgId_month_key` ON `subscriptionpayment`;
CREATE UNIQUE INDEX `subscriptionpayment_orgId_month_key` ON `subscriptionpayment`(`orgId`, `month`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `SuperAdmin_username_key` ON `superadmin`;
CREATE UNIQUE INDEX `superadmin_username_key` ON `superadmin`(`username`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Transaction_orgId_date_idx` ON `transaction`;
CREATE INDEX `transaction_orgId_date_idx` ON `transaction`(`orgId`, `date`);

-- RedefineIndex (drop first: MySQL index names ignore case)
DROP INDEX `Transaction_orgId_type_refNo_key` ON `transaction`;
CREATE UNIQUE INDEX `transaction_orgId_type_refNo_key` ON `transaction`(`orgId`, `type`, `refNo`);

-- AddForeignKey
ALTER TABLE `subscriptionpayment` ADD CONSTRAINT `subscriptionpayment_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orguser` ADD CONSTRAINT `orguser_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `membercategory` ADD CONSTRAINT `membercategory_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `member` ADD CONSTRAINT `member_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `member` ADD CONSTRAINT `member_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `membercategory`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `fileasset` ADD CONSTRAINT `fileasset_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity` ADD CONSTRAINT `activity_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `notice` ADD CONSTRAINT `notice_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `noticeattachment` ADD CONSTRAINT `noticeattachment_noticeId_fkey` FOREIGN KEY (`noticeId`) REFERENCES `notice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `financecategory` ADD CONSTRAINT `financecategory_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `openingbalance` ADD CONSTRAINT `openingbalance_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaction` ADD CONSTRAINT `transaction_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `transaction` ADD CONSTRAINT `transaction_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `financecategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `feeplan` ADD CONSTRAINT `feeplan_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberfee` ADD CONSTRAINT `memberfee_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberfee` ADD CONSTRAINT `memberfee_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `memberfee` ADD CONSTRAINT `memberfee_feePlanId_fkey` FOREIGN KEY (`feePlanId`) REFERENCES `feeplan`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contribution` ADD CONSTRAINT `contribution_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `contribution` ADD CONSTRAINT `contribution_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `committee` ADD CONSTRAINT `committee_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `committeedesignation` ADD CONSTRAINT `committeedesignation_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `committeemember` ADD CONSTRAINT `committeemember_committeeId_fkey` FOREIGN KEY (`committeeId`) REFERENCES `committee`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `committeemember` ADD CONSTRAINT `committeemember_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meeting` ADD CONSTRAINT `meeting_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meeting` ADD CONSTRAINT `meeting_committeeId_fkey` FOREIGN KEY (`committeeId`) REFERENCES `committee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `agendaitem` ADD CONSTRAINT `agendaitem_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meetinginvitee` ADD CONSTRAINT `meetinginvitee_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meetinginvitee` ADD CONSTRAINT `meetinginvitee_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `meetingattachment` ADD CONSTRAINT `meetingattachment_meetingId_fkey` FOREIGN KEY (`meetingId`) REFERENCES `meeting`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `event` ADD CONSTRAINT `event_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `eventregistration` ADD CONSTRAINT `eventregistration_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `eventregistration` ADD CONSTRAINT `eventregistration_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pushsubscription` ADD CONSTRAINT `pushsubscription_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pushsubscription` ADD CONSTRAINT `pushsubscription_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `bankreconciliation` ADD CONSTRAINT `bankreconciliation_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `poll` ADD CONSTRAINT `poll_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `polloption` ADD CONSTRAINT `polloption_pollId_fkey` FOREIGN KEY (`pollId`) REFERENCES `poll`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pollvote` ADD CONSTRAINT `pollvote_pollId_fkey` FOREIGN KEY (`pollId`) REFERENCES `poll`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pollvote` ADD CONSTRAINT `pollvote_optionId_fkey` FOREIGN KEY (`optionId`) REFERENCES `polloption`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pollvote` ADD CONSTRAINT `pollvote_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumthread` ADD CONSTRAINT `forumthread_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumthread` ADD CONSTRAINT `forumthread_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumreply` ADD CONSTRAINT `forumreply_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `forumthread`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumreply` ADD CONSTRAINT `forumreply_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumimage` ADD CONSTRAINT `forumimage_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `forumthread`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumlike` ADD CONSTRAINT `forumlike_threadId_fkey` FOREIGN KEY (`threadId`) REFERENCES `forumthread`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `forumlike` ADD CONSTRAINT `forumlike_memberId_fkey` FOREIGN KEY (`memberId`) REFERENCES `member`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
