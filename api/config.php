<?php
// DATABASE_URL is supplied by hosted deployments. Local XAMPP uses the ZIP schema.
$databaseUrl = getenv('DATABASE_URL');
if ($databaseUrl !== false && $databaseUrl !== '') {
    $db = parse_url($databaseUrl);
    if (!$db || empty($db['host']) || empty($db['user']) || empty(ltrim($db['path'] ?? '', '/'))) {
        throw new RuntimeException('Invalid DATABASE_URL configuration.');
    }
    $database = [
        'host' => $db['host'],
        'port' => $db['port'] ?? 3306,
        'name' => rawurldecode(ltrim($db['path'], '/')),
        'user' => rawurldecode($db['user']),
        'pass' => rawurldecode($db['pass'] ?? ''),
    ];
} elseif (PHP_SAPI === 'cli' || in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) {
    $database = [
        'host' => getenv('SUBAYBAY_DB_HOST') ?: '127.0.0.1',
        'port' => (int)(getenv('SUBAYBAY_DB_PORT') ?: 3306),
        'name' => 'subaybay_db',
        'user' => getenv('SUBAYBAY_DB_USER') ?: 'root',
        'pass' => (string)getenv('SUBAYBAY_DB_PASSWORD'),
    ];
} else {
    throw new RuntimeException('Set DATABASE_URL for hosted deployments.');
}

return [
    'env' => $databaseUrl ? 'production' : 'local',
    'db' => $database + ['charset' => 'utf8mb4'],

    // Philippine timezone
    'timezone' => 'Asia/Manila',

    // Maximum report upload: 5 MB
    'max_upload_bytes' => 5 * 1024 * 1024,

    // Login protection
    'login_max_attempts'   => 5,
    'login_window_minutes' => 15,

    // Session configuration
    'session_idle_minutes' => 120,
    'session_name'         => 'SUBAYBAYSESSID',
];
