-- The person who took the money when an income was not paid directly to the club (empty = paid to the club)
ALTER TABLE `transaction` ADD COLUMN `receivedBy` VARCHAR(160) NULL;
