<?php
/**
 * Reports submitted by barangays.
 *
 *   GET  submissions                 list (scoped by role)
 *   POST submissions                 secretary uploads / resubmits  (multipart: activityId, notes, file)
 *   GET  submissions/:id             one report + its history
 *   PUT  submissions/:id/review      captain (stage 1) or super admin (stage 2)
 *   GET  submissions/:id/file        download (?inline=1 to open PDFs / images in the browser)
 */

const EVENT_LABELS = [
    'submitted'        => 'Report prepared and sent to the Barangay Captain',
    'resubmitted'      => 'Revised report sent to the Barangay Captain',
    'captain_approved' => 'Approved by the Barangay Captain and transmitted to DILG',
    'captain_returned' => 'Returned for revision by the Barangay Captain',
    'dilg_confirmed'   => 'Confirmed by DILG',
    'dilg_denied'      => 'Denied by DILG',
];

class SubmissionConflict extends Exception {}

function route_submissions($method, array $p)
{
    $user = require_login();

    if ($method === 'GET' && count($p) === 0) {
        list_submissions($user);
    }
    if ($method === 'POST' && count($p) === 0) {
        create_submission($user);
    }
    if (count($p) >= 1) {
        $id = route_id($p[0]);
        if ($method === 'GET' && count($p) === 1) {
            show_submission($user, $id);
        }
        if ($method === 'PUT' && count($p) === 2 && $p[1] === 'review') {
            review_submission($user, $id);
        }
        if ($method === 'GET' && count($p) === 2 && $p[1] === 'file') {
            download_submission($user, $id);
        }
    }
}

/** The submission if this user may see it, otherwise a 404 (never reveal other barangays' reports). */
function visible_submission($user, $id)
{
    $row = q_one(submission_select() . ' WHERE s.id = ?', [$id]);
    if (!$row) {
        fail(404, 'Report not found.');
    }
    if ($user['role'] !== 'super-admin' && (int)$row['barangay_id'] !== (int)$user['barangay_id']) {
        fail(404, 'Report not found.');
    }
    return $row;
}

function list_submissions($user)
{
    if ($user['role'] === 'super-admin') {
        // DILG only sees reports the captain has already transmitted.
        $rows = q_all(submission_select() . " WHERE s.status IN ('pending_dilg', 'confirmed', 'denied')
                      ORDER BY s.sent_to_captain_at DESC, s.id DESC");
    } else {
        $rows = q_all(submission_select() . ' WHERE s.barangay_id = ? ORDER BY s.sent_to_captain_at DESC, s.id DESC',
            [(int)$user['barangay_id']]);
    }
    json_out(array_map('submission_json', $rows));
}

function show_submission($user, $id)
{
    $row    = visible_submission($user, $id);
    $events = q_all('SELECT e.event_type, e.remarks, e.created_at, x.full_name, x.role
                     FROM submission_events e LEFT JOIN users x ON x.id = e.actor_id
                     WHERE e.submission_id = ? ORDER BY e.created_at, e.id', [$id]);
    $out = submission_json($row);
    $out['events'] = array_map(function ($e) {
        return ['type' => $e['event_type'], 'label' => EVENT_LABELS[$e['event_type']],
                'remarks' => $e['remarks'], 'at' => $e['created_at'],
                'actor' => $e['full_name'], 'actorRole' => $e['role']];
    }, $events);
    json_out($out);
}

function create_submission($user)
{
    if ($user['role'] !== 'secretary') {
        fail(403, 'Only the Barangay Secretary can submit reports.');
    }
    $barangayId = (int)$user['barangay_id'];
    $body       = read_body();
    $activityId = isset($body['activityId']) ? (int)$body['activityId'] : 0;
    $notes      = field_str($body, 'notes', 2000, 'Notes');

    $activity = q_one('SELECT a.* FROM activities a
                       JOIN activity_barangays ab ON ab.activity_id = a.id AND ab.barangay_id = ?
                       WHERE a.id = ?', [$barangayId, $activityId]);
    if (!$activity) {
        fail(404, 'That activity is not assigned to your barangay.');
    }
    $existing = q_one('SELECT * FROM submissions WHERE activity_id = ? AND barangay_id = ?', [$activityId, $barangayId]);
    if ($existing && !in_array($existing['status'], ['returned', 'denied'], true)) {
        fail(409, 'This report was already submitted.');
    }
    // A first submission needs the activity to still be open; a returned report may always be revised.
    $now = now_sql();
    if (!$existing && ($activity['status'] === 'closed' || $activity['cutoff_at'] < $now)) {
        fail(409, 'Submission is closed for this activity (the cut-off passed or the period was closed).');
    }

    $file = store_upload('file', true);   // validates and saves; fails with 400 on a bad file

    $pdo = db();
    try {
        $pdo->beginTransaction();
        if ($existing) {
            $stmt = q("UPDATE submissions SET submitted_by = ?, file_name = ?, file_path = ?, file_size = ?, notes = ?,
                              status = 'pending_captain', captain_remarks = NULL, dilg_remarks = NULL,
                              sent_to_captain_at = ?, captain_reviewed_at = NULL, dilg_reviewed_at = NULL
                       WHERE id = ? AND status IN ('returned', 'denied')",
                [$user['id'], $file['name'], $file['path'], $file['size'], $notes, $now, $existing['id']]);
            if ($stmt->rowCount() !== 1) {
                throw new SubmissionConflict('conflict');
            }
            $submissionId = (int)$existing['id'];
            $eventType    = 'resubmitted';
        } else {
            q("INSERT INTO submissions (activity_id, barangay_id, submitted_by, file_name, file_path, file_size, notes,
                                        status, submitted_at, sent_to_captain_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_captain', ?, ?)",
                [$activityId, $barangayId, $user['id'], $file['name'], $file['path'], $file['size'], $notes, $now, $now]);
            $submissionId = (int)$pdo->lastInsertId();
            $eventType    = 'submitted';
        }
        q('INSERT INTO submission_events (submission_id, event_type, actor_id, remarks, created_at) VALUES (?, ?, ?, ?, ?)',
            [$submissionId, $eventType, $user['id'], $notes !== '' ? $notes : null, $now]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        delete_stored_file($file['path']);
        if ($e instanceof SubmissionConflict || ($e instanceof PDOException && (string)$e->getCode() === '23000')) {
            fail(409, 'This report was already submitted.');
        }
        throw $e;
    }
    if ($existing) {
        delete_stored_file($existing['file_path']);   // the replaced file is no longer needed
    }
    json_out(['id' => $submissionId, 'message' => $existing ? 'Revised report sent to the Barangay Captain.' : 'Report sent to the Barangay Captain.'], 201);
}

function review_submission($user, $id)
{
    if (!in_array($user['role'], ['captain', 'super-admin'], true)) {
        fail(403, 'You are not allowed to review reports.');
    }
    $sub = visible_submission($user, $id);
    $body     = read_body();
    $decision = field_str($body, 'decision', 10);
    $remarks  = field_str($body, 'remarks', 2000, 'Remarks');

    if (!in_array($decision, ['approve', 'return'], true)) {
        fail(400, 'Decision must be approve or return.');
    }
    if ($decision === 'return' && $remarks === '') {
        fail(400, $user['role'] === 'captain'
            ? 'Please enter revision instructions before returning this report.'
            : 'Please enter the reason for denying this report.');
    }

    $now = now_sql();
    if ($user['role'] === 'captain') {
        $from   = 'pending_captain';
        $to     = $decision === 'approve' ? 'pending_dilg' : 'returned';
        $event  = $decision === 'approve' ? 'captain_approved' : 'captain_returned';
        $update = 'UPDATE submissions SET status = ?, captain_remarks = ?, captain_reviewed_at = ? WHERE id = ? AND status = ?';
    } else {
        $from   = 'pending_dilg';
        $to     = $decision === 'approve' ? 'confirmed' : 'denied';
        $event  = $decision === 'approve' ? 'dilg_confirmed' : 'dilg_denied';
        $update = 'UPDATE submissions SET status = ?, dilg_remarks = ?, dilg_reviewed_at = ? WHERE id = ? AND status = ?';
    }
    if ($sub['status'] !== $from) {
        fail(409, 'This report is no longer waiting for your review (current status: ' . STATUS_LABELS[$sub['status']] . ').');
    }

    $pdo = db();
    $pdo->beginTransaction();
    $stmt = q($update, [$to, $remarks !== '' ? $remarks : null, $now, $id, $from]);
    if ($stmt->rowCount() !== 1) {          // someone else reviewed it a moment ago
        $pdo->rollBack();
        fail(409, 'This report was just updated by someone else. Please refresh.');
    }
    q('INSERT INTO submission_events (submission_id, event_type, actor_id, remarks, created_at) VALUES (?, ?, ?, ?, ?)',
        [$id, $event, $user['id'], $remarks !== '' ? $remarks : null, $now]);
    $pdo->commit();

    json_out(['status' => $to, 'statusLabel' => STATUS_LABELS[$to]]);
}

function download_submission($user, $id)
{
    $sub = visible_submission($user, $id);
    send_stored_file($sub['file_path'], $sub['file_name'], !empty($_GET['inline']));
}
