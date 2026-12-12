-- Select the existing subaybay_db before importing. Safe to run more than once.
-- No DROP, no existing activity or submission records are modified.
SET @migration_sql = IF(
  EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activities' AND COLUMN_NAME = 'recurrence_end_date'),
  'SELECT ''recurrence_end_date already exists'' AS migration_status',
  'ALTER TABLE activities ADD COLUMN recurrence_end_date DATE NULL'
);
PREPARE recurrence_migration FROM @migration_sql;
EXECUTE recurrence_migration;
DEALLOCATE PREPARE recurrence_migration;
