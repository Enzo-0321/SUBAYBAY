<?php
// Key: set the GEMINI_API_KEY environment variable on the host.
// Models: tried in this order. If one is busy, slow, or gone, the next one answers.
// Override without editing code: GEMINI_MODELS="model-a,model-b,model-c"
$models = array_values(array_filter(array_map('trim', explode(',', getenv('GEMINI_MODELS') ?: ''))));

return [
    'gemini_api_key' => getenv('GEMINI_API_KEY') ?: '',
    'models'         => $models ?: [
        'gemini-3.1-flash-lite',
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-3.6-flash',
    ],
];
