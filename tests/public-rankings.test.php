<?php
// Exercise production ranking logic without loading the live database.
require __DIR__ . '/../api/lib/scoring.php';
require __DIR__ . '/../api/routes/public.php';
require __DIR__ . '/../api/routes/rankings.php';

function now_sql() { return '2026-12-12'; }
function json_out($data) { $GLOBALS['response'] = $data; }
function require_login($roles) { return ['role' => 'super-admin']; }
function q_all($sql, $args = []) {
    if (strpos($sql, 'FROM barangays') !== false) {
        return [['id'=>1,'name'=>'Z'], ['id'=>2,'name'=>'A'], ['id'=>3,'name'=>'B'], ['id'=>4,'name'=>'D']];
    }
    $deadline = '2026-12-03';
    if (count($args) === 1 && substr($deadline, 0, 7) !== $args[0]) return [];
    if (count($args) === 2 && ($deadline < $args[0] || $deadline > $args[1])) return [];
    return array_map(function ($id) use ($deadline) {
        return ['barangay_id'=>$id, 'submission_id'=>$id, 'sub_status'=>'confirmed',
                'submitted_at'=>$id === 3 ? '2026-12-04' : '2026-12-01', 'deadline_at'=>$deadline];
    }, [1,2,3]);
}

foreach (['', '2026-12', '2026-11'] as $month) {
    $_GET = $month ? ['month'=>$month] : [];
    public_rankings();
    $rows = $response['rankings'];
    $_GET = $month ? ['dateFrom'=>$month.'-01', 'dateTo'=>date('Y-m-t', strtotime($month.'-01'))] : [];
    route_rankings('GET', []);
    $expected = array_map(function ($a) {
        return ['rank'=>$a['rank'], 'barangay'=>$a['name'], 'points'=>$a['points'],
                'possible'=>$a['possible'], 'compliance'=>$a['compliance']];
    }, $response);
    if ($expected !== $rows || count($rows) !== 4) throw new Exception('Ranking mismatch');
    echo "PASS ranking parity $month " . json_encode(array_column($rows, 'rank')) . PHP_EOL;
}
