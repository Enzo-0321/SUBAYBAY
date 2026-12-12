<?php
/** Sign in / sign out / who am I / change password / super-admin profile. */

function route_login($method, array $p)
{
    if ($method !== 'POST') {
        fail(405, 'Use POST to sign in.');
    }
    $body     = read_body();
    $username = strtolower(field_str($body, 'username', 60, 'Username'));
    $password = isset($body['password']) && !is_array($body['password']) ? (string)$body['password'] : '';
    if ($username === '' || $password === '') {
        fail(400, 'Please enter your username and password.');
    }

    // Slow down password guessing: per username+IP, and per IP overall.
    $ip     = client_ip();
    $since  = date('Y-m-d H:i:s', time() - (int)cfg('login_window_minutes', 15) * 60);
    $maxTry = (int)cfg('login_max_attempts', 5);
    $pairFails = (int)q_val('SELECT COUNT(*) FROM login_attempts WHERE username = ? AND ip_address = ? AND attempted_at > ?',
        [$username, $ip, $since]);
    $ipFails   = (int)q_val('SELECT COUNT(*) FROM login_attempts WHERE ip_address = ? AND attempted_at > ?', [$ip, $since]);
    if ($pairFails >= $maxTry || $ipFails >= $maxTry * 4) {
        fail(429, 'Too many failed sign-in attempts. Please wait ' . (int)cfg('login_window_minutes', 15) . ' minutes and try again.');
    }

    $user = q_one('SELECT u.*, b.name AS barangay_name FROM users u
                   LEFT JOIN barangays b ON b.id = u.barangay_id WHERE u.username = ?', [$username]);
    // Always run a hash check so response time does not reveal whether the username exists.
    $hash = $user ? $user['password_hash'] : '$2y$10$dOVhdHvJ4aUK3LGm62mxUuIQgoaAYimXzua1URrYBEdeDAeJu22vG';
    $ok   = password_verify($password, $hash);

    if (!$user || !$ok) {
        q('INSERT INTO login_attempts (username, ip_address, attempted_at) VALUES (?, ?, ?)', [$username, $ip, now_sql()]);
        // Keep the table small.
        q('DELETE FROM login_attempts WHERE attempted_at < ?', [date('Y-m-d H:i:s', time() - 86400)]);
        fail(401, 'Invalid username or password.');
    }
    if ($user['status'] !== 'active') {
        fail(403, 'This account is inactive. Please contact the DILG Municipal Office.');
    }

    q('DELETE FROM login_attempts WHERE username = ? AND ip_address = ?', [$username, $ip]);
    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_DEFAULT), $user['id']]);
    }
    q('UPDATE users SET last_login_at = ? WHERE id = ?', [now_sql(), $user['id']]);

    start_session();
    session_regenerate_id(true);          // prevents session fixation
    $_SESSION['uid']  = (int)$user['id'];
    $_SESSION['last'] = time();
    session_write_close();

    $payload = user_payload($user);
    $payload['home'] = $user['role'] . '/dashboard.html';
    json_out($payload);
}

function route_logout($method, array $p)
{
    if ($method !== 'POST') {
        fail(405, 'Use POST to sign out.');
    }
    end_session();
    json_out(['message' => 'Signed out.']);
}

function route_me($method, array $p)
{
    if ($method !== 'GET') {
        fail(405, 'Method not allowed.');
    }
    $user = require_login();
    json_out(user_payload($user));
}

/** Super admin changes own password; captain/secretary accounts can only be reset by Super Admin. */
function route_password($method, array $p)
{
    if ($method !== 'PUT') {
        fail(405, 'Method not allowed.');
    }
    $user = require_login(['super-admin']);
    $body = read_body();
    $current = isset($body['currentPassword']) ? (string)$body['currentPassword'] : '';
    $new     = isset($body['newPassword']) ? (string)$body['newPassword'] : '';

    if (!password_verify($current, $user['password_hash'])) {
        fail(400, 'Your current password is wrong.');
    }
    if ($problem = password_problem($new)) {
        fail(400, $problem);
    }
    if (hash_equals($current, $new)) {
        fail(400, 'The new password must be different from the current one.');
    }
    q('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?',
        [password_hash($new, PASSWORD_DEFAULT), $user['id']]);
    json_out(['message' => 'Password changed.']);
}

/** Super admin edits own display name + email. */
function route_profile($method, array $p)
{
    if ($method !== 'PUT') {
        fail(405, 'Method not allowed.');
    }
    $user  = require_login(['super-admin']);
    $body  = read_body();
    $name  = field_required($body, 'name', 120, 'Full name');
    $email = field_required($body, 'email', 150, 'Email');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail(400, 'Please enter a valid email address.');
    }
    q('UPDATE users SET full_name = ?, email = ? WHERE id = ?', [$name, $email, $user['id']]);
    json_out(['message' => 'Profile saved.']);
}
