-- CreateTable
CREATE TABLE `BankReconciliation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `orgId` INTEGER NOT NULL,
    `statementDate` DATE NOT NULL,
    `bankName` VARCHAR(120) NULL,
    `bankBalance` DECIMAL(12, 2) NOT NULL,
    `fileId` INTEGER NOT NULL,
    `notes` VARCHAR(500) NULL,
    `uploadedBy` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BankReconciliation_orgId_createdAt_idx`(`orgId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `BankReconciliation` ADD CONSTRAINT `BankReconciliation_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
