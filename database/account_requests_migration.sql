-- Apply to the EXISTING subaybay_db (select that database first).
-- Non-destructive: no DROP, no existing records removed or changed.
CREATE TABLE IF NOT EXISTS account_creation_requests (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  barangay_id INT UNSIGNED NOT NULL,
  role ENUM('captain','secretary') NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  requested_by INT UNSIGNED NULL,
  status ENUM('pending','fulfilled','declined') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_request_position (barangay_id, role, status),
  CONSTRAINT fk_account_request_barangay FOREIGN KEY (barangay_id) REFERENCES barangays(id),
  CONSTRAINT fk_account_request_user FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
