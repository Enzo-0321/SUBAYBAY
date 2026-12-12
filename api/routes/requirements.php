<?php
/** Captain + secretary: the activities assigned to my barangay, with my barangay's report status for each. */

function route_requirements($method, array $p)
{
    $user = require_login(['captain', 'secretary']);

    if ($method === 'GET' && count($p) === 0) {
        $now  = now_sql();
        $rows = assignment_rows(['barangayId' => (int)$user['barangay_id']]);
        json_out(array_map(function ($r) use ($now) {
            return requirement_json($r, $now);
        }, $rows));
    }
}
