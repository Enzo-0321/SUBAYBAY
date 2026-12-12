-- Select your existing SUBAYBAY database first. Safe to repeat.
SET @migration_sql = IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activities' AND COLUMN_NAME = 'attachment_name'),
  'SELECT 1',
  'ALTER TABLE activities ADD COLUMN attachment_name VARCHAR(255) NULL'
);
PREPARE activity_migration FROM @migration_sql;
EXECUTE activity_migration;
DEALLOCATE PREPARE activity_migration;

SET @migration_sql = IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activities' AND COLUMN_NAME = 'attachment_path'),
  'SELECT 1',
  'ALTER TABLE activities ADD COLUMN attachment_path CHAR(32) NULL'
);
PREPARE activity_migration FROM @migration_sql;
EXECUTE activity_migration;
DEALLOCATE PREPARE activity_migration;
