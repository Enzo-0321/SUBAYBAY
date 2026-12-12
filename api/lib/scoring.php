<?php
/**
 * Compliance scoring and report-status rules, in ONE place so rankings,
 * compliance pages, dashboards, reports and the public page always agree.
 *
 * Scoring (per barangay per activity):
 *   confirmed by DILG, first submitted on/before the deadline  -> 1.0 point
 *   confirmed by DILG, first submitted after deadline (late)   -> 0.5 point
 *   denied by DILG                                             -> 0 points
 *   nothing submitted and the activity has ended               -> 0 points
 *   still in progress (open, or waiting on captain / DILG)     -> not scored yet
 *
 * An activity "has ended" when its cut-off time passed or the Super Admin
 * marked it Closed.  Only scored reports count toward "possible points".
 */

const POINTS_ON_TIME = 1.0;
const POINTS_LATE    = 0.5;

const STATUS_LABELS = [
    'pending_captain' => 'For Captain Review',
    'returned'        => 'Returned for Revision',
    'pending_dilg'    => 'Pending DILG Review',
    'confirmed'       => 'Confirmed by DILG',
    'denied'          => 'Denied by DILG',
];

/**
 * Every (activity, barangay) assignment joined with its submission (if any).
 * $f keys (all optional): barangayId, activityId, title, frequency, period, deadlineMonth (YYYY-MM)
 */
function assignment_rows(array $f = [])
{
    $where = [];
    $args  = [];
    if (!empty($f['barangayId']))    { $where[] = 'ab.barangay_id = ?';       $args[] = (int)$f['barangayId']; }
    if (!empty($f['activityId']))    { $where[] = 'a.id = ?';                 $args[] = (int)$f['activityId']; }
    if (!empty($f['title']))         { $where[] = 'a.title = ?';              $args[] = $f['title']; }
    if (!empty($f['frequency']))     { $where[] = 'a.frequency = ?';          $args[] = $f['frequency']; }
    if (!empty($f['period']))        { $where[] = 'a.period_label = ?';       $args[] = $f['period']; }
    if (!empty($f['dateFrom']))      { $where[] = 'DATE(a.deadline_at) >= ?'; $args[] = $f['dateFrom']; }
    if (!empty($f['dateTo']))        { $where[] = 'DATE(a.deadline_at) <= ?'; $args[] = $f['dateTo']; }
    if (!empty($f['deadlineMonth'])) { $where[] = "DATE_FORMAT(a.deadline_at, '%Y-%m') = ?"; $args[] = $f['deadlineMonth']; }

    $sql = "SELECT a.id AS activity_id, a.title, a.description, a.attachment_name, a.frequency, a.period_label,
                   a.deadline_at, a.cutoff_at, a.status AS activity_status,
                   b.id AS barangay_id, b.name AS barangay,
                   s.id AS submission_id, s.status AS sub_status, s.file_name, s.file_size, s.notes,
                   s.captain_remarks, s.dilg_remarks, s.submitted_at, s.sent_to_captain_at,
                   s.captain_reviewed_at, s.dilg_reviewed_at, s.updated_at AS sub_updated_at
            FROM activity_barangays ab
            JOIN activities a ON a.id = ab.activity_id
            JOIN barangays  b ON b.id = ab.barangay_id
            LEFT JOIN submissions s ON s.activity_id = a.id AND s.barangay_id = b.id"
         . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
         . ' ORDER BY a.deadline_at DESC, a.id DESC, b.name ASC';
    return q_all($sql, $args);
}

/** Has this activity ended for submissions (cut-off passed, or manually closed)? */
function activity_ended(array $row, $now = null)
{
    $now = $now ?: now_sql();
    return $row['activity_status'] === 'closed' || $row['cutoff_at'] < $now;
}

/** 'on_time' | 'late' | null (null when never submitted). Decided by the FIRST submission time. */
function submission_timing(array $row)
{
    if (empty($row['submission_id'])) {
        return null;
    }
    return $row['submitted_at'] <= $row['deadline_at'] ? 'on_time' : 'late';
}

/**
 * Score one assignment.
 * result: on_time | late | denied | missing | pending | open
 */
function score_row(array $row, $now = null)
{
    $now    = $now ?: now_sql();
    $timing = submission_timing($row);
    $status = $row['sub_status'];

    if ($status === 'confirmed') {
        $late = ($timing === 'late');
        return ['result' => $late ? 'late' : 'on_time', 'points' => $late ? POINTS_LATE : POINTS_ON_TIME,
                'possible' => 1.0, 'timing' => $timing];
    }
    if ($status === 'denied') {
        return ['result' => 'denied', 'points' => 0.0, 'possible' => 1.0, 'timing' => $timing];
    }
    if ($status !== null) {                         // still moving through captain / DILG review
        return ['result' => 'pending', 'points' => 0.0, 'possible' => 0.0, 'timing' => $timing];
    }
    if (activity_ended($row, $now)) {
        return ['result' => 'missing', 'points' => 0.0, 'possible' => 1.0, 'timing' => null];
    }
    return ['result' => 'open', 'points' => 0.0, 'possible' => 0.0, 'timing' => null];
}

const RESULT_LABELS = [
    'on_time' => 'Confirmed - On Time',
    'late'    => 'Confirmed - Late',
    'denied'  => 'Denied by DILG',
    'missing' => 'No Submission',
    'pending' => 'Pending Review',
    'open'    => 'Not Yet Scored',
];

/**
 * What a barangay user sees for an assignment.
 * group: pending | revision | captain | submitted | overdue   (used by filters + dashboard counts)
 */
function barangay_stage(array $row, $now = null)
{
    $now    = $now ?: now_sql();
    $status = $row['sub_status'];
    $ended  = activity_ended($row, $now);

    if ($status === null) {
        if ($ended) {
            return ['group' => 'overdue', 'label' => 'Overdue', 'canSubmit' => false, 'willBeLate' => false];
        }
        return ['group' => 'pending', 'label' => 'Pending', 'canSubmit' => true,
                'willBeLate' => $now > $row['deadline_at']];
    }
    switch ($status) {
        case 'pending_captain':
            return ['group' => 'captain', 'label' => STATUS_LABELS[$status], 'canSubmit' => false, 'willBeLate' => false];
        case 'returned':
        case 'denied':
            return ['group' => 'revision', 'label' => STATUS_LABELS[$status], 'canSubmit' => true, 'willBeLate' => false];
        default: // pending_dilg, confirmed
            return ['group' => 'submitted', 'label' => STATUS_LABELS[$status], 'canSubmit' => false, 'willBeLate' => false];
    }
}

function is_due_soon(array $row, $now = null)
{
    $now = $now ?: now_sql();
    if ($row['sub_status'] !== null || activity_ended($row, $now)) {
        return false;
    }
    return $row['deadline_at'] >= $now && strtotime($row['deadline_at']) - strtotime($now) <= 3 * 86400;
}

/** Add up scored assignments into a barangay summary. */
function summarize(array $scored)
{
    $s = ['onTime' => 0, 'late' => 0, 'missing' => 0, 'denied' => 0, 'pending' => 0,
          'assigned' => 0, 'points' => 0.0, 'possible' => 0.0];
    foreach ($scored as $r) {
        $s['assigned']++;
        $s['points']   += $r['points'];
        $s['possible'] += $r['possible'];
        switch ($r['result']) {
            case 'on_time': $s['onTime']++;  break;
            case 'late':    $s['late']++;    break;
            case 'missing': $s['missing']++; break;
            case 'denied':  $s['denied']++;  break;
            case 'pending': $s['pending']++; break;
        }
    }
    $s['compliance'] = $s['possible'] > 0 ? round(100 * $s['points'] / $s['possible'], 1) : null;
    return $s;
}

/**
 * Rank all barangays by compliance. Ties share a rank (1, 2, 2, 4).
 * Barangays with nothing scored yet are listed last with rank = null.
 */
function rank_barangays(array $filters = [])
{
    $now = now_sql();
    $by  = [];
    foreach (q_all('SELECT id, name FROM barangays ORDER BY name') as $b) {
        $by[(int)$b['id']] = ['id' => (int)$b['id'], 'name' => $b['name'], 'rows' => []];
    }
    foreach (assignment_rows($filters) as $row) {
        $by[(int)$row['barangay_id']]['rows'][] = score_row($row, $now);
    }
    $out = [];
    foreach ($by as $b) {
        $out[] = array_merge(['id' => $b['id'], 'name' => $b['name']], summarize($b['rows']));
    }
    usort($out, function ($a, $b) {
        $ca = $a['compliance'] === null ? -1 : $a['compliance'];
        $cb = $b['compliance'] === null ? -1 : $b['compliance'];
        if ($ca !== $cb) return $cb <=> $ca;
        if ($a['points'] !== $b['points']) return $b['points'] <=> $a['points'];
        return strcasecmp($a['name'], $b['name']);
    });
    $rank = 0; $position = 0; $prev = null;
    foreach ($out as &$r) {
        $position++;
        if ($r['compliance'] === null) {
            $r['rank'] = null;
            continue;
        }
        $key = $r['compliance'] . '|' . $r['points'];
        if ($key !== $prev) {
            $rank = $position;
            $prev = $key;
        }
        $r['rank'] = $rank;
    }
    unset($r);
    return $out;
}
