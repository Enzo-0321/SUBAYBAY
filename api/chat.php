<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

$debug = getenv('CHAT_DEBUG') === '1';
ini_set('display_errors', '0');
set_exception_handler(function ($error) use ($debug) {
    error_log('[chat] ' . $error);
    fail(500, $debug ? $error->getMessage() : 'Chatbot server error.');
});
register_shutdown_function(function () use ($debug) {
    $last = error_get_last();
    if ($last && in_array($last['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_RECOVERABLE_ERROR], true)) {
        error_log('[chat] ' . $last['message']);
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(['error' => $debug ? $last['message'] : 'Chatbot server error.']);
    }
});

function fail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail(405, 'POST only.');
}

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '') {
    $originHost = parse_url($origin, PHP_URL_HOST);
    $thisHost = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? '');
    if (!$originHost || strcasecmp($originHost, $thisHost) !== 0) {
        fail(403, 'Not allowed.');
    }
}

foreach (['chat_config.php', 'chat_knowledge.php'] as $needed) {
    if (!is_file(__DIR__ . '/' . $needed)) {
        fail(500, 'Missing file: api/' . $needed);
    }
}
$config = require __DIR__ . '/chat_config.php';
$apiKey = trim((string)($config['gemini_api_key'] ?? ''));
$models = array_values(array_filter((array)($config['models'] ?? [$config['model'] ?? '']), function ($name) {
    return is_string($name) && preg_match('/^[A-Za-z0-9._-]+$/', $name);
}));
if ($apiKey === '' || strpos($apiKey, 'PASTE_YOUR') === 0 || !$models) {
    fail(500, 'Chatbot is not configured.');
}

// Simple per-IP limit: 10 messages a minute, 150 a day (skipped if the host has no writable temp folder).
$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$limitFile = rtrim(sys_get_temp_dir(), '/\\') . '/subaybay_chat_' . md5($ip) . '.json';
$now = time();
$hits = [];
if (is_file($limitFile)) {
    $saved = json_decode((string)@file_get_contents($limitFile), true);
    $hits = is_array($saved) ? array_values(array_filter($saved, function ($time) use ($now) {
        return is_int($time) && $now - $time < 86400;
    })) : [];
}
$lastMinute = count(array_filter($hits, function ($time) use ($now) { return $now - $time < 60; }));
if ($lastMinute >= 10 || count($hits) >= 150) {
    fail(429, '429 Too Many Requests');
}
$hits[] = $now;
@file_put_contents($limitFile, json_encode($hits), LOCK_EX);

$body = json_decode((string)file_get_contents('php://input'), true);
$incoming = is_array($body) ? ($body['contents'] ?? null) : null;
if (!is_array($incoming) || count($incoming) < 1 || count($incoming) > 40) {
    fail(400, 'Bad request.');
}

$contents = [];
$totalLength = 0;
foreach ($incoming as $turn) {
    $role = is_array($turn) ? ($turn['role'] ?? '') : '';
    $text = is_array($turn) ? ($turn['parts'][0]['text'] ?? null) : null;
    if (!in_array($role, ['user', 'model'], true) || !is_string($text)) {
        fail(400, 'Bad request.');
    }
    $totalLength += strlen($text);
    $contents[] = ['role' => $role, 'parts' => [['text' => $text]]];
}
if (end($contents)['role'] !== 'user') {
    fail(400, 'Bad request.');
}
if ($totalLength > 12000) {
    fail(400, 'Message too long.');
}

$payload = json_encode([
    'systemInstruction' => ['parts' => [['text' => (string)require __DIR__ . '/chat_knowledge.php']]],
    'contents' => $contents,
    'generationConfig' => ['maxOutputTokens' => 350, 'temperature' => 0.5],
]);
$headers = ['Content-Type: application/json', 'x-goog-api-key: ' . $apiKey];

function callModel(string $model, string $payload, array $headers, int $timeout): array
{
    $url = (getenv('GEMINI_BASE_URL') ?: 'https://generativelanguage.googleapis.com') . '/v1beta/models/' . $model . ':generateContent';
    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_POST => true, CURLOPT_POSTFIELDS => $payload, CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => $timeout,
        ]);
        $response = curl_exec($curl);
        $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
        curl_close($curl);
        return [$status, $response === false ? '' : (string)$response];
    }
    $context = stream_context_create(['http' => [
        'method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $payload, 'timeout' => $timeout, 'ignore_errors' => true,
    ]]);
    $response = @file_get_contents($url, false, $context);
    $status = 0;
    if (isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $match)) {
        $status = (int)$match[1];
    }
    return [$status, $response === false ? '' : $response];
}

// Remember which models just failed (and which one worked last) so later requests skip bad models instantly.
$stateFile = rtrim(sys_get_temp_dir(), '/\\') . '/subaybay_chat_models.json';
$state = json_decode((string)@file_get_contents($stateFile), true);
$state = is_array($state) ? $state : [];
$down = is_array($state['down'] ?? null) ? $state['down'] : [];
$good = $state['good'] ?? '';
$saveState = function () use (&$down, &$good, $stateFile, $now) {
    $down = array_filter($down, function ($until) use ($now) { return is_int($until) && $until > $now; });
    @file_put_contents($stateFile, json_encode(['down' => $down, 'good' => $good]), LOCK_EX);
};

if ($good !== '' && in_array($good, $models, true)) {
    $models = array_merge([$good], array_diff($models, [$good]));
}
$ready = array_values(array_filter($models, function ($name) use ($down, $now) { return ($down[$name] ?? 0) <= $now; }));
$order = $ready ?: $models;

$started = microtime(true);
foreach ($order as $model) {
    $remaining = 20 - (int)(microtime(true) - $started);
    if ($remaining < 3) break;
    [$status, $response] = callModel($model, $payload, $headers, min(8, $remaining));
    $data = json_decode($response, true);
    $text = is_array($data) ? ($data['candidates'][0]['content']['parts'][0]['text'] ?? '') : '';

    if ($status === 200 && $text !== '') {
        $good = $model;
        unset($down[$model]);
        $saveState();
        echo json_encode(['candidates' => $data['candidates'], 'model' => $model]);
        exit;
    }
    if ($status === 401 || $status === 403) {
        fail(500, 'The chatbot key was rejected. Check GEMINI_API_KEY.');
    }
    if ($status === 0 || $status === 429 || $status >= 500) {
        $down[$model] = $now + ($status === 429 ? 90 : 60);
    } elseif ($status === 404) {
        $down[$model] = $now + 600;
    }
}
$saveState();

http_response_code(503);
echo json_encode(['error' => 'The AI is busy right now. Please try again in a moment.', 'offline' => true]);
