-- Who can see a discussion: every member (existing discussions) or the members of one committee
ALTER TABLE `forumthread`
    ADD COLUMN `audienceType` ENUM('ALL', 'CATEGORY', 'COMMITTEE') NOT NULL DEFAULT 'ALL',
    ADD COLUMN `audienceRefId` INTEGER NULL;
