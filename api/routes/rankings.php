<?php
/** Super admin: barangay ranking by compliance.  GET rankings?title=&frequency=&period= */

/** Read the shared activity filters from the query string. */
function score_filters_from_query()
{
    $f = [];
    if (!empty($_GET['title']))     $f['title']     = (string)$_GET['title'];
    if (!empty($_GET['frequency'])) $f['frequency'] = (string)$_GET['frequency'];
    if (!empty($_GET['period']))    $f['period']    = (string)$_GET['period'];
    if (!empty($_GET['dateFrom']))  $f['dateFrom']  = (string)$_GET['dateFrom'];
    if (!empty($_GET['dateTo']))    $f['dateTo']    = (string)$_GET['dateTo'];
    return $f;
}

function ranking_json(array $r)
{
    return [
        'rank'       => $r['rank'],
        'id'         => $r['id'],
        'name'       => $r['name'],
        'onTime'     => $r['onTime'],
        'late'       => $r['late'],
        'missing'    => $r['missing'],
        'denied'     => $r['denied'],
        'pending'    => $r['pending'],
        'assigned'   => $r['assigned'],
        'points'     => $r['points'],
        'possible'   => $r['possible'],
        'compliance' => $r['compliance'],
    ];
}

function route_rankings($method, array $p)
{
    require_login(['super-admin']);
    if ($method === 'GET' && count($p) === 0) {
        json_out(array_map('ranking_json', rank_barangays(score_filters_from_query())));
    }
}
