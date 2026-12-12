<?php
/** Secretary requests for an unassigned position in their own barangay. Only DILG creates credentials. */
function ensure_account_requests()
{
    // Additive schema upgrade only; never reset existing records.
    if (q_one("SHOW TABLES LIKE 'account_creation_requests'")) return;
    db()->exec("CREATE TABLE IF NOT EXISTS account_creation_requests (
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
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function route_account_requests($method, array $p)
{
    $user = require_login(['super-admin', 'secretary']);
    ensure_account_requests();
    $isAdmin = $user['role'] === 'super-admin';
    if ($method === 'GET' && count($p) === 0) {
        $rows = q_all("SELECT r.id, r.barangay_id, b.name AS barangay, r.role, r.full_name, r.status, r.created_at
                       FROM account_creation_requests r JOIN barangays b ON b.id = r.barangay_id " .
                       ($isAdmin ? "WHERE r.status = 'pending'" : "WHERE r.barangay_id = ?") . " ORDER BY r.id DESC",
                       $isAdmin ? [] : [(int)$user['barangay_id']]);
        $occupied = $isAdmin ? [] : array_column(q_all("SELECT role FROM users WHERE barangay_id = ? AND role IN ('captain','secretary')", [(int)$user['barangay_id']]), 'role');
        json_out(['requests' => $rows, 'occupiedRoles' => $occupied]);
    }
    // New account creation is now restricted to Super Admin only.
    if ($isAdmin && $method === 'PUT' && count($p) === 2 && $p[1] === 'decline') {
        $id = route_id($p[0]);
        $changed = q("UPDATE account_creation_requests SET status = 'declined' WHERE id = ? AND status = 'pending'", [$id])->rowCount();
        if (!$changed) fail(404, 'Pending request not found.');
        json_out(['message' => 'Request declined.']);
    }
    fail(403, 'You are not authorized to perform that account request action.');
}
