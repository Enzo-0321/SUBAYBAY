<?php
// Run from the project root in a terminal:   php install-chatbot.php        (adds the chatbot to every page)
//                                            php install-chatbot.php remove (takes it out again)
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$root = __DIR__;
$remove = ($argv[1] ?? '') === 'remove';
$skip = ['tests', 'node_modules', 'vendor', 'database', 'api'];
$changed = 0;

$files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
foreach ($files as $file) {
    if (strtolower($file->getExtension()) !== 'html') continue;
    $relative = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));
    if (array_intersect(explode('/', $relative), $skip)) continue;

    $html = file_get_contents($file->getPathname());
    $prefix = str_repeat('../', substr_count($relative, '/'));
    $tag = '<script src="' . $prefix . 'assets/chatbot/loader.js" defer></script>';
    $pattern = '#\s*<script src="(?:\.\./)*assets/chatbot/loader\.js" defer></script>#';

    if ($remove) {
        $new = preg_replace($pattern, '', $html);
    } elseif (preg_match($pattern, $html) || stripos($html, '</body>') === false) {
        continue;
    } else {
        $position = strripos($html, '</body>');
        $new = substr($html, 0, $position) . "  $tag\n" . substr($html, $position);
    }
    if ($new !== $html) { file_put_contents($file->getPathname(), $new); $changed++; echo ($remove ? 'removed from ' : 'added to ') . $relative . "\n"; }
}
echo "$changed page(s) updated.\n";
