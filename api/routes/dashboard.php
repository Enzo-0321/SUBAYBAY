<?php
/** One call per dashboard page, shaped for the signed-in role. */

function route_dashboard($method, array $p)
{
    $user = require_login();
    if ($method !== 'GET' || count($p) !== 0) {
        return;
    }
    $now  = now_sql();
    $year = (int)date('Y');

    if ($user['role'] === 'super-admin') {
        $pending = q_all(submission_select() . " WHERE s.status = 'pending_dilg' ORDER BY s.sent_to_captain_at ASC, s.id ASC");
        $unsub = (int)q_val("SELECT COUNT(*) FROM activity_barangays ab
                JOIN activities a ON a.id = ab.activity_id
                LEFT JOIN submissions s ON s.activity_id = a.id AND s.barangay_id = ab.barangay_id
                WHERE s.id IS NULL AND (a.status = 'closed' OR a.cutoff_at < ?) AND YEAR(a.deadline_at) = ?", [$now, $year]);
        $ids = array_column(q_all("SELECT id FROM updates WHERE status = 'published'
                                   ORDER BY published_at DESC, id DESC LIMIT 3"), 'id');
        json_out([
            'year' => $year,
            'kpis' => [
                'activeActivities' => (int)q_val("SELECT COUNT(*) FROM activities WHERE status = 'open' AND cutoff_at >= ?", [$now]),
                'pendingReview'    => count($pending),
                'confirmed'        => (int)q_val("SELECT COUNT(*) FROM submissions WHERE status = 'confirmed' AND YEAR(dilg_reviewed_at) = ?", [$year]),
                'late'             => (int)q_val("SELECT COUNT(*) FROM submissions s JOIN activities a ON a.id = s.activity_id
                                                  WHERE s.submitted_at > a.deadline_at AND YEAR(s.submitted_at) = ?", [$year]),
                'unsubmitted'      => $unsub,
            ],
            'pending' => array_map('submission_json', $pending),
            'updates' => load_updates($ids),
        ]);
    }

    $bid = (int)$user['barangay_id'];
    if ($user['role'] === 'captain') {
        $counts = [];
        foreach (q_all('SELECT status, COUNT(*) AS n FROM submissions WHERE barangay_id = ? GROUP BY status', [$bid]) as $r) {
            $counts[$r['status']] = (int)$r['n'];
        }
        $awaiting = q_all(submission_select() . " WHERE s.barangay_id = ? AND s.status = 'pending_captain'
                                                  ORDER BY s.sent_to_captain_at ASC", [$bid]);
        $recent   = q_all(submission_select() . ' WHERE s.barangay_id = ? ORDER BY s.updated_at DESC, s.id DESC LIMIT 5', [$bid]);
        json_out([
            'kpis' => [
                'awaiting'    => isset($counts['pending_captain']) ? $counts['pending_captain'] : 0,
                'pendingDilg' => isset($counts['pending_dilg']) ? $counts['pending_dilg'] : 0,
                'confirmed'   => isset($counts['confirmed']) ? $counts['confirmed'] : 0,
            ],
            'awaiting' => array_map('submission_json', $awaiting),
            'recent'   => array_map('submission_json', $recent),
            'updates'  => updates_for_barangay($bid, 3),
        ]);
    }

    // secretary
    $groups = ['pending' => 0, 'revision' => 0, 'captain' => 0, 'submitted' => 0, 'overdue' => 0];
    $todo   = [];
    foreach (assignment_rows(['barangayId' => $bid]) as $r) {
        $req = requirement_json($r, $now);
        $groups[$req['group']]++;
        if ($req['group'] === 'pending' || $req['group'] === 'revision') {
            $todo[] = $req;
        }
    }
    usort($todo, function ($a, $b) { return strcmp($a['deadline'], $b['deadline']); });
    json_out([
        'kpis' => [
            'pending'   => $groups['pending'] + $groups['revision'],
            'submitted' => $groups['captain'] + $groups['submitted'],
            'overdue'   => $groups['overdue'],
        ],
        'requirements' => array_slice($todo, 0, 5),
        'updates'      => updates_for_barangay($bid, 3),
    ]);
}
