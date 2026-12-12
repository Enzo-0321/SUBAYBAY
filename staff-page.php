<?php
/** Serve staff HTML through the same active-session and role checks as the API. */
$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
if (!is_string($path) || !preg_match('~^((?:/[^/]+)*)/(super-admin|captain|secretary)/([a-z-]+)\.html$~D', $path, $match)) {
    http_response_code(404);
    exit;
}
define('SUBAYBAY_APP_BASE', $match[1]);
require __DIR__ . '/api/lib/bootstrap.php';
$user = current_user();
header('Cache-Control: private, no-store, max-age=0, must-revalidate');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
if (!$user) {
    header('Location: ' . SUBAYBAY_APP_BASE . '/login.html', true, 303);
    exit;
}
if ($user['role'] !== $match[2]) {
    header('Location: ' . SUBAYBAY_APP_BASE . '/' . $user['role'] . '/dashboard.html', true, 303);
    exit;
}
$file = __DIR__ . '/' . $match[2] . '/' . $match[3] . '.html';
if (!is_file($file)) { http_response_code(404); exit; }
header('Content-Type: text/html; charset=utf-8');
readfile($file);
