<?php
/**
 * Super admin: printable reports.
 *   GET reports?type=summary|ranking|delinquent&title=&frequency=&period=&barangayId=
 * Returns { title, columns:[{key,label,align}], rows:[...] } so the page only has to draw a table.
 */

require_once __DIR__ . '/rankings.php';

function route_reports($method, array $p)
{
    require_login(['super-admin']);
    if ($method !== 'GET' || count($p) !== 0) {
        return;
    }
    $type    = isset($_GET['type']) ? (string)$_GET['type'] : 'summary';
    $filters = score_filters_from_query();
    foreach (['dateFrom', 'dateTo'] as $key) {
        if (!isset($filters[$key])) continue;
        $value = $filters[$key];
        $d = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        if (!$d || $d->format('Y-m-d') !== $value) fail(400, 'Select a valid reporting date.');
    }
    if (isset($filters['dateFrom'], $filters['dateTo']) && $filters['dateFrom'] > $filters['dateTo']) {
        fail(400, 'Start date must be on or before the end date.');
    }
    $onlyBarangay = !empty($_GET['barangayId']) ? (int)$_GET['barangayId'] : 0;
    $now = now_sql();

    if ($type === 'ranking') {
        $rows = [];
        foreach (rank_barangays($filters) as $r) {
            if ($onlyBarangay && $r['id'] !== $onlyBarangay) continue;
            $rows[] = ['rank' => $r['rank'] === null ? '-' : $r['rank'], 'barangay' => $r['name'],
                       'onTime' => $r['onTime'], 'late' => $r['late'], 'missing' => $r['missing'],
                       'points' => number_format($r['points'], 1), 'possible' => number_format($r['possible'], 1),
                       'compliance' => $r['compliance'] === null ? '-' : $r['compliance'] . '%'];
        }
        json_out(['title' => 'Compliance Ranking Sheet', 'columns' => [
            ['key' => 'rank', 'label' => 'Rank', 'align' => 'center'],
            ['key' => 'barangay', 'label' => 'Barangay'],
            ['key' => 'onTime', 'label' => 'On-Time', 'align' => 'center'],
            ['key' => 'late', 'label' => 'Late', 'align' => 'center'],
            ['key' => 'missing', 'label' => 'Missing', 'align' => 'center'],
            ['key' => 'points', 'label' => 'Points Earned', 'align' => 'center'],
            ['key' => 'possible', 'label' => 'Possible Points', 'align' => 'center'],
            ['key' => 'compliance', 'label' => 'Compliance', 'align' => 'center'],
        ], 'rows' => $rows]);
    }

    if ($onlyBarangay) {
        $filters['barangayId'] = $onlyBarangay;
    }
    $assignments = assignment_rows($filters);

    if ($type === 'delinquent') {
        $rows = [];
        foreach ($assignments as $r) {
            $s = score_row($r, $now);
            if (!in_array($s['result'], ['late', 'missing', 'denied'], true)) continue;
            $rows[] = ['barangay' => $r['barangay'], 'activity' => $r['title'], 'period' => $r['period_label'],
                       'deadline' => $r['deadline_at'], 'submittedAt' => $r['submitted_at'] ?: null,
                       'result' => $s['result'] === 'late' ? 'Late' : ($s['result'] === 'denied' ? 'Denied' : 'Missing')];
        }
        usort($rows, function ($a, $b) { return strcmp($a['barangay'], $b['barangay']) ?: strcmp($a['deadline'], $b['deadline']); });
        json_out(['title' => 'Late & Delinquent Log', 'columns' => [
            ['key' => 'barangay', 'label' => 'Barangay'],
            ['key' => 'activity', 'label' => 'Activity'],
            ['key' => 'period', 'label' => 'Period'],
            ['key' => 'deadline', 'label' => 'Deadline', 'format' => 'datetime'],
            ['key' => 'submittedAt', 'label' => 'Submitted', 'format' => 'datetime'],
            ['key' => 'result', 'label' => 'Result', 'align' => 'center'],
        ], 'rows' => $rows]);
    }

    if ($type !== 'summary') {
        fail(400, 'Unknown report type.');
    }
    // One official sheet per activity occurrence, with the exact saved title.
    $barangays = q_all('SELECT id, name FROM barangays ORDER BY name');
    $sheets = [];
    foreach ($assignments as $r) {
        $id = (int)$r['activity_id'];
        if (!isset($sheets[$id])) {
            $sheets[$id] = [
                'id' => $id, 'title' => $r['title'], 'period' => $r['period_label'],
                'frequency' => $r['frequency'], 'deadline' => $r['deadline_at'], 'rows' => []
            ];
        }
        $score = score_row($r, $now);
        $sheets[$id]['rows'][(int)$r['barangay_id']] = [
            'barangay' => $r['barangay'], 'submittedAt' => $r['submitted_at'],
            'status' => $score['result'] === 'pending' ? (STATUS_LABELS[$r['sub_status']] ?? RESULT_LABELS['pending']) : RESULT_LABELS[$score['result']],
            'score' => $score['possible'] > 0 ? $score['points'] : null,
            'remarks' => $r['dilg_remarks'] ?: ($r['captain_remarks'] ?: '')
        ];
    }
    foreach ($sheets as &$sheet) {
        $ordered = [];
        foreach ($barangays as $b) {
            if ($onlyBarangay && (int)$b['id'] !== $onlyBarangay) continue;
            $ordered[] = $sheet['rows'][(int)$b['id']] ?? [
                'barangay' => $b['name'], 'submittedAt' => null, 'status' => 'Not assigned',
                'score' => null, 'remarks' => ''
            ];
        }
        $sheet['rows'] = $ordered;
    }
    unset($sheet);
    $groups = [];
    foreach ($assignments as $r) {
        $key = $r['barangay_id'] . '|' . $r['title'];
        if (!isset($groups[$key])) {
            $groups[$key] = ['barangay' => $r['barangay'], 'activity' => $r['title'], 'onTime' => 0, 'late' => 0, 'missing' => 0, 'denied' => 0];
        }
        $res = score_row($r, $now)['result'];
        if ($res === 'on_time') $groups[$key]['onTime']++;
        elseif ($res === 'late') $groups[$key]['late']++;
        elseif ($res === 'missing') $groups[$key]['missing']++;
        elseif ($res === 'denied') $groups[$key]['denied']++;
    }
    $rows = array_values($groups);
    usort($rows, function ($a, $b) { return strcmp($a['barangay'], $b['barangay']) ?: strcmp($a['activity'], $b['activity']); });
    json_out(['title' => 'Submission Summary', 'sheets' => array_values($sheets), 'columns' => [
        ['key' => 'barangay', 'label' => 'Barangay'],
        ['key' => 'activity', 'label' => 'Activity'],
        ['key' => 'onTime', 'label' => 'On-Time', 'align' => 'center', 'class' => 'stat-ontime'],
        ['key' => 'late', 'label' => 'Late', 'align' => 'center', 'class' => 'stat-late'],
        ['key' => 'missing', 'label' => 'Missing', 'align' => 'center', 'class' => 'stat-missing'],
        ['key' => 'denied', 'label' => 'Denied', 'align' => 'center'],
    ], 'rows' => $rows]);
}
