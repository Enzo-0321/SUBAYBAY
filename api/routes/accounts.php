<?php
/** Super admin: manage the barangay captain / secretary accounts. */
require_once __DIR__ . '/account_requests.php';

function route_accounts($method, array $p)
{
    $admin = require_login(['super-admin']);

    // Serialize creation by barangay to prevent concurrent duplicate roles even on existing databases.
    if ($method === 'POST' && count($p) === 0) {
        $body = read_body();
        $barangayId = (int)($body['barangayId'] ?? 0);
        $role = field_required($body, 'role', 20, 'Position');
        $name = field_required($body, 'name', 120, 'Full name');
        $username = strtolower(field_required($body, 'username', 60, 'Username'));
        $password = field_required($body, 'newPassword', 72, 'Password');
        if (!in_array($role, ['captain', 'secretary'], true)) fail(400, 'Select Captain or Secretary.');
        if (!preg_match('/^[a-z0-9._@-]+$/', $username)) fail(400, 'Username may contain letters, numbers, dots, underscores, @ and hyphens.');
        if ($problem = password_problem($password)) fail(400, $problem);
        ensure_account_requests();
        $pdo = db();
        $pdo->beginTransaction();
        try {
            if (!q_one('SELECT id FROM barangays WHERE id = ? FOR UPDATE', [$barangayId])) {
                $pdo->rollBack(); fail(400, 'Select a valid barangay.');
            }
            if (q_one('SELECT id FROM users WHERE barangay_id = ? AND role = ?', [$barangayId, $role])) {
                $pdo->rollBack(); fail(409, 'An account already exists for that barangay and position.');
            }
            if (q_one('SELECT id FROM users WHERE username = ?', [$username])) {
                $pdo->rollBack(); fail(409, 'This username is already in use.');
            }
            q('INSERT INTO users (username, password_hash, full_name, role, barangay_id, status, must_change_password) VALUES (?, ?, ?, ?, ?, ?, 0)',
                [$username, password_hash($password, PASSWORD_DEFAULT), $name, $role, $barangayId, 'active']);
            $id = (int)$pdo->lastInsertId();
            q("UPDATE account_creation_requests SET status = 'fulfilled' WHERE barangay_id = ? AND role = ? AND status = 'pending'", [$barangayId, $role]);
            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($e->getCode() === '23000') fail(409, 'An account with this username or position already exists.');
            throw $e;
        }
        json_out(['id' => $id, 'message' => 'Account created successfully.'], 201);
    }

    if ($method === 'DELETE' && count($p) === 1) {
        $id = route_id($p[0]);
        $target = q_one("SELECT id, username FROM users WHERE id = ? AND role IN ('captain', 'secretary')", [$id]);
        if (!$target) fail(404, 'Account not found.');
        $pdo = db(); $pdo->beginTransaction();
        try {
            q('DELETE FROM login_attempts WHERE username = ?', [$target['username']]);
            q("DELETE FROM users WHERE id = ? AND role IN ('captain', 'secretary')", [$id]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
        json_out(['message' => 'Account permanently deleted. Historical reports are retained.']);
    }

    // GET accounts
    if ($method === 'GET' && count($p) === 0) {
        $rows = q_all("SELECT u.id, u.username, u.full_name, u.role, u.status, u.last_login_at,
                              u.barangay_id, b.name AS barangay
                       FROM users u JOIN barangays b ON b.id = u.barangay_id
                       WHERE u.role IN ('captain', 'secretary')
                       ORDER BY b.name, u.role");
        json_out(array_map(function ($r) {
            return [
                'id'          => (int)$r['id'],
                'username'    => $r['username'],
                'name'        => $r['full_name'],
                'role'        => $r['role'],
                'roleLabel'   => $r['role'] === 'captain' ? 'Barangay Captain' : 'Barangay Secretary',
                'status'      => $r['status'],
                'barangayId'  => (int)$r['barangay_id'],
                'barangay'    => $r['barangay'],
                'lastLoginAt' => $r['last_login_at'],
            ];
        }, $rows));
    }

    if (count($p) === 2) {
        $id     = route_id($p[0]);
        $target = q_one("SELECT id, role FROM users WHERE id = ? AND role IN ('captain', 'secretary')", [$id]);
        if (!$target) {
            fail(404, 'Account not found.');
        }

        // PUT accounts/:id/status   { status: active | inactive }
        if ($p[1] === 'status' && $method === 'PUT') {
            $status = field_str(read_body(), 'status', 10);
            if (!in_array($status, ['active', 'inactive'], true)) {
                fail(400, 'Status must be active or inactive.');
            }
            q('UPDATE users SET status = ? WHERE id = ?', [$status, $id]);
            json_out(['status' => $status]);
        }

        // POST accounts/:id/reset-password   { newPassword?: string }
        if ($p[1] === 'reset-password' && $method === 'POST') {
            $given = field_str(read_body(), 'newPassword', 72, 'Temporary password');
            if ($given !== '') {
                if ($problem = password_problem($given)) {
                    fail(400, $problem);
                }
                $temp = $given;
            } else {
                // No look-alike characters (0/O, 1/l/I) so it is easy to read out loud.
                $alphabet = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                $temp = '';
                for ($i = 0; $i < 10; $i++) {
                    $temp .= $alphabet[random_int(0, strlen($alphabet) - 1)];
                }
                $temp .= random_int(10, 99);   // guarantees at least one digit
            }
            q('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?',
                [password_hash($temp, PASSWORD_DEFAULT), $id]);
            q('DELETE FROM login_attempts WHERE username = (SELECT username FROM users WHERE id = ?)', [$id]);
            json_out(['temporaryPassword' => $temp,
                      'message' => 'Password reset. Give this new password to the account holder.']);
        }
    }
}
