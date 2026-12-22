-- Activity Log: who did it
ALTER TABLE `activity` ADD COLUMN `actor` VARCHAR(120) NULL,
    ADD COLUMN `actorRole` VARCHAR(10) NULL;

-- Club-wide push notification switch, on by default
ALTER TABLE `organization` ADD COLUMN `pushEnabled` BOOLEAN NOT NULL DEFAULT true;
