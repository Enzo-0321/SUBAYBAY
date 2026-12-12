<?php
/**
 * File uploads and downloads.
 *
 * Files live in api/storage/uploads/ under a random name with NO extension
 * (the original name is kept in the database).  That folder is closed to the
 * web by its .htaccess, and files are only ever served by the API after a
 * permission check.
 */

const ALLOWED_UPLOADS = [
    'pdf'  => 'application/pdf',
    'doc'  => 'application/msword',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls'  => 'application/vnd.ms-excel',
    'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png'  => 'image/png',
];

const ALLOWED_IMAGE_UPLOADS = [
    'jpg'  => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png'  => 'image/png',
];

function upload_dir()
{
    $dir = __DIR__ . '/../storage/uploads';
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    return $dir;
}

/** Does the start of the file match what its extension claims? */
function signature_matches($ext, $path)
{
    $fh = @fopen($path, 'rb');
    if (!$fh) {
        return false;
    }
    $head = fread($fh, 8);
    fclose($fh);
    switch ($ext) {
        case 'pdf':            return strncmp($head, '%PDF', 4) === 0;
        case 'png':            return strncmp($head, "\x89PNG", 4) === 0;
        case 'jpg':
        case 'jpeg':           return strncmp($head, "\xFF\xD8\xFF", 3) === 0;
        case 'docx':
        case 'xlsx':           return strncmp($head, "PK", 2) === 0;
        case 'doc':
        case 'xls':            return strncmp($head, "\xD0\xCF\x11\xE0", 4) === 0;
    }
    return false;
}

function upload_error_message($code)
{
    switch ($code) {
        case UPLOAD_ERR_INI_SIZE:
        case UPLOAD_ERR_FORM_SIZE:
            return 'That file is larger than the server allows.';
        case UPLOAD_ERR_PARTIAL:
            return 'The file was only partly uploaded. Please try again.';
        case UPLOAD_ERR_NO_FILE:
            return 'Please attach a file.';
        default:
            return 'The file could not be uploaded.';
    }
}

/**
 * Validate and store an uploaded file from $_FILES[$field].
 * Returns ['name' => original name, 'path' => stored name, 'size' => bytes],
 * or null when no file was sent and $required is false.  Fails with 400 on problems.
 */
function store_upload($field, $required = true)
{
    if (!isset($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) {
        if ($required) {
            fail(400, 'Please attach a file (PDF, DOC, DOCX, XLS, XLSX, JPG or PNG).');
        }
        return null;
    }
    $file = $_FILES[$field];
    if (is_array($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
        fail(400, upload_error_message(is_array($file['error']) ? UPLOAD_ERR_NO_FILE : $file['error']));
    }
    $max = (int)cfg('max_upload_bytes', 5 * 1024 * 1024);
    if ($file['size'] <= 0) {
        fail(400, 'The file is empty.');
    }
    if ($file['size'] > $max) {
        fail(400, 'File is too large. The limit is ' . round($max / 1048576, 1) . ' MB.');
    }
    $original = basename(str_replace('\\', '/', (string)$file['name']));
    $ext      = strtolower(pathinfo($original, PATHINFO_EXTENSION));
    if (!isset(ALLOWED_UPLOADS[$ext])) {
        fail(400, 'Only PDF, DOC, DOCX, XLS, XLSX, JPG and PNG files are accepted.');
    }
    if (!is_uploaded_file($file['tmp_name']) || !signature_matches($ext, $file['tmp_name'])) {
        fail(400, "That file does not look like a real .{$ext} file.");
    }
    $stored = bin2hex(random_bytes(16));
    if (!move_uploaded_file($file['tmp_name'], upload_dir() . '/' . $stored)) {
        error_log('[SUBAYBAY] move_uploaded_file failed for ' . $stored);
        fail(500, 'The server could not save the file. Please try again.');
    }
    // Keep a readable name but strip anything odd; 255 characters maximum.
    $clean = preg_replace('/[^\p{L}\p{N}\s._()\-]/u', '_', $original);
    if (str_length($clean) > 200) {
        $clean = substr($clean, 0, 190) . '.' . $ext;
    }
    return ['name' => $clean, 'path' => $stored, 'size' => (int)$file['size']];
}

/**
 * Validate and store an uploaded JPG/PNG portrait image from $_FILES[$field].
 * Returns ['name' => original name, 'path' => stored name, 'size' => bytes], or null if omitted.
 */
function store_image_upload($field, $required = false)
{
    if (!isset($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) {
        if ($required) {
            fail(400, 'Please attach a photo (JPG or PNG).');
        }
        return null;
    }
    $file = $_FILES[$field];
    if (is_array($file['error']) || $file['error'] !== UPLOAD_ERR_OK) {
        fail(400, upload_error_message(is_array($file['error']) ? UPLOAD_ERR_NO_FILE : $file['error']));
    }
    $max = (int)cfg('max_upload_bytes', 5 * 1024 * 1024);
    if ($file['size'] <= 0) {
        fail(400, 'The image file is empty.');
    }
    if ($file['size'] > $max) {
        fail(400, 'Photo is too large. The limit is ' . round($max / 1048576, 1) . ' MB.');
    }
    $original = basename(str_replace('\\', '/', (string)$file['name']));
    $ext      = strtolower(pathinfo($original, PATHINFO_EXTENSION));
    if (!isset(ALLOWED_IMAGE_UPLOADS[$ext])) {
        fail(400, 'Only JPG and PNG images are accepted for official portraits.');
    }
    if (!is_uploaded_file($file['tmp_name']) || !signature_matches($ext, $file['tmp_name'])) {
        fail(400, "That file does not look like a real .{$ext} image.");
    }
    $stored = bin2hex(random_bytes(16));
    if (!move_uploaded_file($file['tmp_name'], upload_dir() . '/' . $stored)) {
        error_log('[SUBAYBAY] move_uploaded_file failed for portrait ' . $stored);
        fail(500, 'The server could not save the photo. Please try again.');
    }
    $clean = preg_replace('/[^\p{L}\p{N}\s._()\-]/u', '_', $original);
    if (str_length($clean) > 200) {
        $clean = substr($clean, 0, 190) . '.' . $ext;
    }
    return ['name' => $clean, 'path' => $stored, 'size' => (int)$file['size']];
}

function delete_stored_file($storedName)
{
    if ($storedName && preg_match('/^[a-f0-9]{32}$/', $storedName)) {
        @unlink(upload_dir() . '/' . $storedName);
    }
}

/** Stream a stored file to the browser (caller has already checked permission). */
function send_stored_file($storedName, $downloadName, $inline = false)
{
    if (!$storedName || !preg_match('/^[a-f0-9]{32}$/', $storedName)) {
        fail(404, 'File not found.');
    }
    $path = upload_dir() . '/' . $storedName;
    if (!is_file($path)) {
        fail(404, 'The file is missing from the server.');
    }
    $ext  = strtolower(pathinfo($downloadName, PATHINFO_EXTENSION));
    $type = isset(ALLOWED_UPLOADS[$ext]) ? ALLOWED_UPLOADS[$ext] : 'application/octet-stream';
    $canInline = $inline && in_array($ext, ['pdf', 'jpg', 'jpeg', 'png'], true);

    $ascii = preg_replace('/[^A-Za-z0-9._-]/', '_', $downloadName);
    http_response_code(200);
    header('Content-Type: ' . $type);
    header('Content-Length: ' . filesize($path));
    header('Content-Disposition: ' . ($canInline ? 'inline' : 'attachment')
        . '; filename="' . $ascii . '"; filename*=UTF-8\'\'' . rawurlencode($downloadName));
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, no-store, max-age=0, must-revalidate');
    readfile($path);
    exit;
}
