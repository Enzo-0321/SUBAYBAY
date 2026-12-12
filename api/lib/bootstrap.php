<?php
/**
 * Shared plumbing for every API route: configuration, database,
 * sessions, JSON responses, input helpers and sign-in guards.
 * Plain PHP 7.4+ (no framework, no Composer).
 */

// Never print PHP errors into API responses (they would corrupt the JSON).
ini_set('display_errors', '0');
error_reporting(E_ALL);

const APP_HEADER_NAME  = 'HTTP_X_REQUESTED_WITH';
const APP_HEADER_VALUE = 'SubayBay';

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

function cfg($key, $default = null)
{
    static $config = null;
    if ($config === null) {
        $config = require __DIR__ . '/../config.php';
    }
    $value = $config;
    foreach (explode('.', $key) as $part) {
        if (!is_array($value) || !array_key_exists($part, $value)) {
            return $default;
        }
        $value = $value[$part];
    }
    return $value;
}

function is_production()
{
    return cfg('env', 'local') === 'production';
}

/* ------------------------------------------------------------------ */
/* Responses                                                           */
/* ------------------------------------------------------------------ */

function send_api_headers()
{
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');
}

function json_out($data, $status = 200)
{
    http_response_code($status);
    send_api_headers();
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}

function fail($status, $message, array $extra = [])
{
    json_out(array_merge(['message' => $message], $extra), $status);
}

set_exception_handler(function ($e) {
    error_log('[SUBAYBAY] ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    $payload = ['message' => 'Something went wrong on the server. Please try again.'];
    try {
        if (!is_production()) {
            $payload['detail'] = $e->getMessage();
        }
    } catch (Throwable $configError) {
        // Configuration failures still return a generic JSON response.
    }
    if (!headers_sent()) {
        json_out($payload, 500);
    }
});

date_default_timezone_set(cfg('timezone', 'Asia/Manila'));

/* ------------------------------------------------------------------ */
/* Database                                                            */
/* ------------------------------------------------------------------ */

function db()
{
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }
    $c = cfg('db');
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $c['host'], $c['port'], $c['name'], $c['charset']);
    $offset = (new DateTime('now', new DateTimeZone(cfg('timezone'))))->format('P'); // e.g. +08:00
    try {
        $pdo = new PDO($dsn, $c['user'], $c['pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_STRINGIFY_FETCHES  => false,
        ]);
    } catch (PDOException $e) {
        error_log('[SUBAYBAY] Database connection failed: ' . $e->getMessage());
        $payload = ['message' => 'Cannot connect to the database. Check the settings in api/config.php.'];
        if (!is_production()) {
            $payload['detail'] = $e->getMessage();
        }
        json_out($payload, 500);
    }
    $pdo->exec("SET NAMES utf8mb4");
    $pdo->exec("SET time_zone = '" . $offset . "'");
    return $pdo;
}

/** Run a query and return the statement. */
function q($sql, array $params = [])
{
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

function q_all($sql, array $params = [])
{
    return q($sql, $params)->fetchAll();
}

function q_one($sql, array $params = [])
{
    $row = q($sql, $params)->fetch();
    return $row === false ? null : $row;
}

function q_val($sql, array $params = [])
{
    $row = q($sql, $params)->fetch(PDO::FETCH_NUM);
    return $row === false ? null : $row[0];
}

/** "?, ?, ?" for an IN (...) list. */
function placeholders($count)
{
    return implode(', ', array_fill(0, $count, '?'));
}

function now_sql()
{
    return date('Y-m-d H:i:s');
}

/* ------------------------------------------------------------------ */
/* Request                                                             */
/* ------------------------------------------------------------------ */

function request_method()
{
    static $method = null;
    if ($method !== null) {
        return $method;
    }
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    // Some free hosts block PUT/DELETE, so the browser sends POST + this header.
    if ($method === 'POST' && !empty($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE'])) {
        $override = strtoupper($_SERVER['HTTP_X_HTTP_METHOD_OVERRIDE']);
        if (in_array($override, ['PUT', 'DELETE'], true)) {
            $method = $override;
        }
    }
    return $method;
}

/** Block cross-site form posts: browsers cannot add this header cross-origin without CORS approval. */
function enforce_csrf_header()
{
    $method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    if (($_SERVER[APP_HEADER_NAME] ?? '') !== APP_HEADER_VALUE) {
        fail(403, 'Request blocked (missing security header). Reload the page and try again.');
    }
}

/** JSON body, or form fields for multipart / urlencoded requests. */
function read_body()
{
    static $body = null;
    if ($body !== null) {
        return $body;
    }
    $type = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
    if (strpos($type, 'application/json') !== false) {
        $decoded = json_decode(file_get_contents('php://input'), true);
        $body = is_array($decoded) ? $decoded : [];
    } else {
        $body = $_POST;
    }
    return $body;
}

function str_length($s)
{
    return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s);
}

/** Trimmed string field; fails with 400 when it is too long. */
function field_str(array $src, $key, $max = 255, $label = null)
{
    $value = isset($src[$key]) && !is_array($src[$key]) ? trim((string)$src[$key]) : '';
    if (str_length($value) > $max) {
        fail(400, ($label ?: ucfirst($key)) . " must be {$max} characters or fewer.");
    }
    return $value;
}

function field_required(array $src, $key, $max, $label)
{
    $value = field_str($src, $key, $max, $label);
    if ($value === '') {
        fail(400, "{$label} is required.");
    }
    return $value;
}

function field_bool(array $src, $key)
{
    if (!isset($src[$key])) {
        return false;
    }
    $v = $src[$key];
    return $v === true || $v === 1 || $v === '1' || $v === 'true' || $v === 'on';
}

/** Accepts 2026-11-30T17:00 or 2026-11-30 17:00[:00]; returns 'Y-m-d H:i:s' or null. */
function parse_datetime($value)
{
    $value = trim((string)$value);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/', $value, $m)) {
        return null;
    }
    if (!checkdate((int)$m[2], (int)$m[3], (int)$m[1]) || (int)$m[4] > 23 || (int)$m[5] > 59) {
        return null;
    }
    return sprintf('%04d-%02d-%02d %02d:%02d:%02d', $m[1], $m[2], $m[3], $m[4], $m[5], isset($m[6]) ? $m[6] : 0);
}

function client_ip()
{
    return substr($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0', 0, 45);
}

/** The id from a route part, or 404. */
function route_id($part)
{
    if ($part === null || !ctype_digit((string)$part)) {
        fail(404, 'Not found.');
    }
    return (int)$part;
}

/* ------------------------------------------------------------------ */
/* Sessions + sign-in guards                                           */
/* ------------------------------------------------------------------ */

function start_session()
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    // Scope the cookie to this app's folder (e.g. /subaybay/) so other XAMPP apps do not collide.
    $base = defined('SUBAYBAY_APP_BASE') ? SUBAYBAY_APP_BASE : rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php'))), '/');
    session_name(cfg('session_name', 'SUBAYBAYSESSID'));
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => $base === '' ? '/' : $base . '/',
        'secure'   => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function end_session()
{
    start_session();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

/**
 * The signed-in user, loaded fresh from the database on every request so that
 * deactivating an account or changing a role takes effect immediately.
 * Returns null when nobody is signed in.
 */
function current_user()
{
    static $loaded = false, $user = null;
    if ($loaded) {
        return $user;
    }
    $loaded = true;

    // Skip session work entirely when the browser sent no session cookie.
    if (empty($_COOKIE[cfg('session_name', 'SUBAYBAYSESSID')])) {
        return null;
    }
    start_session();
    $uid  = isset($_SESSION['uid']) ? (int)$_SESSION['uid'] : 0;
    $last = isset($_SESSION['last']) ? (int)$_SESSION['last'] : 0;
    $idle = (int)cfg('session_idle_minutes', 120) * 60;

    if ($uid > 0 && $last > 0 && (time() - $last) > $idle) {
        end_session();
        return null;
    }
    if ($uid > 0) {
        $row = q_one(
            'SELECT u.*, b.name AS barangay_name FROM users u
             LEFT JOIN barangays b ON b.id = u.barangay_id WHERE u.id = ?',
            [$uid]
        );
        if ($row && $row['status'] === 'active') {
            $user = $row;
            if (time() - $last > 60) {
                $_SESSION['last'] = time();
            }
        } else {
            end_session();
            return null;
        }
    }
    // Release the session file lock so parallel requests are not serialised.
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_write_close();
    }
    return $user;
}

/** JSON shape of a user, as the browser sees it. */
function user_payload(array $u)
{
    return [
        'id'                 => (int)$u['id'],
        'username'           => $u['username'],
        'name'               => $u['full_name'],
        'email'              => $u['email'],
        'role'               => $u['role'],
        'barangayId'         => $u['barangay_id'] !== null ? (int)$u['barangay_id'] : null,
        'barangay'           => isset($u['barangay_name']) ? $u['barangay_name'] : null,
        'status'             => $u['status'],
        'mustChangePassword' => is_production() && $u['role'] === 'super-admin' && (int)$u['must_change_password'] === 1,
        'year'               => (int)date('Y'),
        'sessionIdleSeconds' => (int)cfg('session_idle_minutes', 120) * 60,
    ];
}

/** Require a signed-in user. $roles empty = any role. */
function require_login(array $roles = [])
{
    $user = current_user();
    if (!$user) {
        fail(401, 'Please sign in.');
    }
    // In production a super-admin holding a temporary password may only change it or sign out.
    if (is_production() && $user['role'] === 'super-admin' && (int)$user['must_change_password'] === 1) {
        $route = $GLOBALS['SUBAYBAY_ROUTE_ROOT'] ?? '';
        if (!in_array($route, ['me', 'password', 'logout'], true)) {
            fail(403, 'Please choose a new password before continuing.', ['code' => 'password_change_required']);
        }
    }
    if ($roles && !in_array($user['role'], $roles, true)) {
        fail(403, 'You are not allowed to do that.');
    }
    return $user;
}

function password_problem($password)
{
    if (str_length($password) < 8) {
        return 'Password must be at least 8 characters.';
    }
    if (str_length($password) > 72) {
        return 'Password must be 72 characters or fewer.';
    }
    if (!preg_match('/[A-Za-z]/', $password) || !preg_match('/\d/', $password)) {
        return 'Password must contain at least one letter and one number.';
    }
    return null;
}
