<?php
// Read only bounded text from PHP's temporary upload. Never extract or persist the archive.
function activity_preview_xml($zip, $entry)
{
    $info = $zip->statName($entry);
    if (!$info || $info['size'] > 1048576) return null;
    $xml = $zip->getFromName($entry, 1048576);
    if (!$xml || strpos($xml, "\0") !== false || stripos($xml, '<!DOCTYPE') !== false) return null;
    $doc = new DOMDocument();
    if (!@$doc->loadXML($xml, LIBXML_NONET | LIBXML_COMPACT)) return null;
    return $doc;
}

function preview_activity_document()
{
    $file = $_FILES['attachment'] ?? null;
    $ext = strtolower(pathinfo((string)($file['name'] ?? ''), PATHINFO_EXTENSION));
    if (!$file || $file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])
        || $file['size'] > cfg('max_upload_bytes', 5242880) || !in_array($ext, ['docx','xlsx'], true)) {
        fail(400, 'Choose a Word or Excel document up to 5 MB.');
    }
    $fallback = 'Text preview unavailable. Download the file to check its contents.';
    if (!class_exists('ZipArchive') || !class_exists('DOMDocument')) json_out(['text' => $fallback]);
    $zip = new ZipArchive();
    if ($zip->open($file['tmp_name']) !== true) json_out(['text' => $fallback]);
    $lines = [];
    if ($ext === 'docx') {
        $doc = activity_preview_xml($zip, 'word/document.xml');
        if ($doc) foreach ($doc->getElementsByTagNameNS('*', 'p') as $p) {
            if (count($lines) >= 80) break;
            $lines[] = trim($p->textContent);
        }
    } else {
        $strings = [];
        $shared = activity_preview_xml($zip, 'xl/sharedStrings.xml');
        if ($shared) foreach ($shared->getElementsByTagNameNS('*', 'si') as $item) {
            if (count($strings) >= 5000) break;
            $strings[] = $item->textContent;
        }
        $sheet = activity_preview_xml($zip, 'xl/worksheets/sheet1.xml');
        if ($sheet) foreach ($sheet->getElementsByTagNameNS('*', 'row') as $row) {
            if (count($lines) >= 40) break;
            $cells = [];
            foreach ($row->getElementsByTagNameNS('*', 'c') as $cell) {
                if (count($cells) >= 15) break;
                $value = $cell->getElementsByTagNameNS('*', 'v')->item(0);
                $text = $value ? $value->textContent : $cell->textContent;
                if ($cell->getAttribute('t') === 's') $text = $strings[(int)$text] ?? '';
                $cells[] = function_exists('mb_substr') ? mb_substr($text, 0, 160) : substr($text, 0, 160);
            }
            $lines[] = implode(" | ", $cells);
        }
    }
    $zip->close();
    $text = trim(implode("\n", $lines));
    if (function_exists('mb_substr')) $text = mb_substr($text, 0, 5000);
    json_out(['text' => $text !== '' ? $text : $fallback]);
}
