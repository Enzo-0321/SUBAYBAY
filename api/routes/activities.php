<?php
/** Super admin: reporting activities (create / list / edit / delete) with automatic recurrence support. */

const FREQUENCIES = ['MONTHLY', 'WEEKLY', 'YEARLY', 'NORMAL'];

function activity_json(array $r, array $barangayIds)
{
    return [
        'id'                 => (int)$r['id'],
        'title'              => $r['title'],
        'description'        => $r['description'],
        'attachmentName'     => $r['attachment_name'] ?? null,
        'frequency'          => $r['frequency'],
        'period'             => $r['period_label'],
        'deadline'           => $r['deadline_at'],
        'cutoff'             => $r['cutoff_at'],
        'status'             => $r['status'],
        'ended'              => $r['status'] === 'closed' || $r['cutoff_at'] < now_sql(),
        'assigned'           => (int)$r['assigned'],
        'submitted'          => (int)$r['submitted'],
        'confirmed'          => (int)$r['confirmed'],
        'barangayIds'        => $barangayIds,
        'recurrenceParentId' => isset($r['recurrence_parent_id']) && $r['recurrence_parent_id'] !== null ? (int)$r['recurrence_parent_id'] : null,
        'isCancelled'        => !empty($r['is_cancelled']),
        'recurrenceEndDate'  => $r['recurrence_end_date'] ?? null,
    ];
}

// Generated occurrences can share a template until individually replaced or removed.
function release_activity_attachment($path)
{
    if ($path && !q_val('SELECT 1 FROM activities WHERE attachment_path = ? LIMIT 1', [$path])) {
        delete_stored_file($path);
    }
}

// Finish the activity and its attachment in the same transaction.
function commit_activity($pdo, $id, $previous = null)
{
    $remove = field_bool(read_body(), 'removeAttachment');
    $file = null;
    try {
        $file = store_upload('attachment', false);
        if ($file || $remove) {
            q('UPDATE activities SET attachment_name = ?, attachment_path = ? WHERE id = ?',
              [$file['name'] ?? null, $file['path'] ?? null, $id]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($file) delete_stored_file($file['path']);
        throw $e;
    }
    if ($file || $remove) release_activity_attachment($previous);
}

function route_activities($method, array $p)
{
    if ($method === 'GET' && count($p) === 2 && $p[1] === 'attachment') {
        $user = require_login(['super-admin', 'captain', 'secretary']);
        $args = [route_id($p[0])];
        $sql = 'SELECT attachment_name, attachment_path FROM activities WHERE id = ? AND attachment_path IS NOT NULL';
        if ($user['role'] !== 'super-admin') {
            $sql .= ' AND EXISTS (SELECT 1 FROM activity_barangays ab WHERE ab.activity_id = activities.id AND ab.barangay_id = ?)';
            $args[] = (int)$user['barangay_id'];
        }
        $file = q_one($sql, $args);
        if (!$file) fail(404, 'Activity attachment not found.');
        send_stored_file($file['attachment_path'], $file['attachment_name'], !empty($_GET['inline']));
    }
    $user = require_login(['super-admin']);

    if ($method === 'POST' && $p === ['preview']) {
        require_once __DIR__ . '/../lib/activity_preview.php';
        preview_activity_document();
    }

    if ($method === 'GET' && count($p) === 0) {
        process_recurring_activities();
        $rows = q_all("SELECT a.*,
                (SELECT COUNT(*) FROM activity_barangays ab WHERE ab.activity_id = a.id) AS assigned,
                (SELECT COUNT(*) FROM submissions s WHERE s.activity_id = a.id) AS submitted,
                (SELECT COUNT(*) FROM submissions s WHERE s.activity_id = a.id AND s.status = 'confirmed') AS confirmed
            FROM activities a ORDER BY a.deadline_at DESC, a.id DESC");
        $map = [];
        foreach (q_all('SELECT activity_id, barangay_id FROM activity_barangays ORDER BY barangay_id') as $r) {
            $map[(int)$r['activity_id']][] = (int)$r['barangay_id'];
        }
        json_out(array_map(function ($r) use ($map) {
            return activity_json($r, isset($map[(int)$r['id']]) ? $map[(int)$r['id']] : []);
        }, $rows));
    }

    if ($method === 'POST' && count($p) === 0) {
        ensure_recurrence_schema();
        $data = validate_activity(read_body());
        $anchorDay   = (int)date('j', strtotime($data['deadline']));
        $isCancelled = $data['status'] === 'closed' ? 1 : 0;

        $pdo = db();
        $pdo->beginTransaction();
        q('INSERT INTO activities (title, description, frequency, period_label, deadline_at, cutoff_at, status,
                                   recurrence_anchor_day, recurrence_end_date, recurrence_next_created, is_cancelled, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
            [$data['title'], $data['description'], $data['frequency'], $data['period'],
             $data['deadline'], $data['cutoff'], $data['status'], $anchorDay, $data['recurrenceEndDate'], $isCancelled, $user['id']]);
        $id = (int)$pdo->lastInsertId();
        foreach ($data['barangayIds'] as $bid) {
            q('INSERT INTO activity_barangays (activity_id, barangay_id) VALUES (?, ?)', [$id, $bid]);
        }
        commit_activity($pdo, $id);
        json_out(['id' => $id, 'message' => 'Activity created.'], 201);
    }

    if (count($p) === 1) {
        $id = route_id($p[0]);
        $existing = q_one('SELECT * FROM activities WHERE id = ?', [$id]);
        if (!$existing) {
            fail(404, 'Activity not found.');
        }

        if ($method === 'PUT') {
            ensure_recurrence_schema();
            $data = validate_activity(read_body());
            $anchorDay   = (int)date('j', strtotime($data['deadline']));
            $isCancelled = $data['status'] === 'closed' ? 1 : 0;
            $nextCreated = (int)($existing['recurrence_next_created'] ?? 0);
            if ($data['frequency'] === 'NORMAL') {
                $nextCreated = 0;
            }

            $pdo = db();
            $pdo->beginTransaction();

            $locked = q_one('SELECT attachment_path FROM activities WHERE id = ? FOR UPDATE', [$id]);
            if (!$locked) {
                $pdo->rollBack();
                fail(404, 'Activity not found.');
            }
            $rootId = (int)(($existing['recurrence_parent_id'] ?? null) ?: $id);
            if ($data['recurrenceEndDate']) {
                // Never silently delete or cancel already-created report records.
                $series = q_all('SELECT id, deadline_at FROM activities WHERE id = ? OR recurrence_parent_id = ? FOR UPDATE', [$rootId, $rootId]);
                $latest = null;
                foreach ($series as $occurrence) {
                    if ((int)$occurrence['id'] === $id) continue;
                    $day = substr($occurrence['deadline_at'], 0, 10);
                    if (!$latest || $day > $latest) $latest = $day;
                }
                if ($latest && $latest > $data['recurrenceEndDate']) {
                    $pdo->rollBack();
                    fail(409, 'The ending date cannot precede an already-generated occurrence (' . $latest . ').');
                }
            }

            $current = array_map('intval', array_column(
                q_all('SELECT barangay_id FROM activity_barangays WHERE activity_id = ?', [$id]), 'barangay_id'));
            $remove = array_values(array_diff($current, $data['barangayIds']));
            if ($remove) {
                $blocked = q_all('SELECT b.name FROM submissions s JOIN barangays b ON b.id = s.barangay_id
                                  WHERE s.activity_id = ? AND s.barangay_id IN (' . placeholders(count($remove)) . ')',
                    array_merge([$id], $remove));
                if ($blocked) {
                    $pdo->rollBack();
                    fail(409, 'Cannot unassign barangays that already submitted: ' . implode(', ', array_column($blocked, 'name')) . '.');
                }
                q('DELETE FROM activity_barangays WHERE activity_id = ? AND barangay_id IN (' . placeholders(count($remove)) . ')',
                    array_merge([$id], $remove));
            }
            foreach (array_diff($data['barangayIds'], $current) as $bid) {
                q('INSERT INTO activity_barangays (activity_id, barangay_id) VALUES (?, ?)', [$id, $bid]);
            }
            q('UPDATE activities SET title = ?, description = ?, frequency = ?, period_label = ?,
                      deadline_at = ?, cutoff_at = ?, status = ?,
                      recurrence_anchor_day = ?, recurrence_end_date = ?, recurrence_next_created = ?, is_cancelled = ?
               WHERE id = ?',
                [$data['title'], $data['description'], $data['frequency'], $data['period'],
                 $data['deadline'], $data['cutoff'], $data['status'],
                 $anchorDay, $data['recurrenceEndDate'], $nextCreated, $isCancelled, $id]);
            if ($data['recurrenceEndDate']) {
                q("UPDATE activities SET recurrence_end_date = ? WHERE (id = ? OR recurrence_parent_id = ?) AND frequency IN ('WEEKLY','MONTHLY','YEARLY')", [$data['recurrenceEndDate'], $rootId, $rootId]);
                // An extended schedule can resume from its last generated occurrence.
                $last = q_one('SELECT id FROM activities WHERE id = ? OR recurrence_parent_id = ? ORDER BY deadline_at DESC, id DESC LIMIT 1', [$rootId, $rootId]);
                if ($last) q("UPDATE activities SET recurrence_next_created = 0 WHERE id = ? AND status = 'open' AND is_cancelled = 0", [$last['id']]);
            }
            commit_activity($pdo, $id, $locked['attachment_path']);
            json_out(['message' => 'Activity saved.']);
        }

        if ($method === 'DELETE') {
            $pdo = db();
            $pdo->beginTransaction();
            $path = q_val('SELECT attachment_path FROM activities WHERE id = ? FOR UPDATE', [$id]);
            $files = q_all('SELECT file_path FROM submissions WHERE activity_id = ?', [$id]);
            q('DELETE FROM activities WHERE id = ?', [$id]);
            $pdo->commit();
            release_activity_attachment($path);
            foreach ($files as $f) {
                delete_stored_file($f['file_path']);
            }
            json_out(['message' => 'Activity and its submissions were deleted.']);
        }
    }
}

function validate_activity(array $b)
{
    $title    = field_required($b, 'title', 150, 'Activity title');
    // Multipart forms use CRLF; count line breaks the same way as the textarea.
    if (is_string($b['description'] ?? null)) {
        $b['description'] = str_replace(["\r\n", "\r"], "\n", $b['description']);
    }
    $desc     = field_required($b, 'description', 5000, 'Description');
    $freq     = strtoupper(field_str($b, 'frequency', 20));
    $period   = field_required($b, 'period', 60, 'Reporting period');
    $deadline = parse_datetime(isset($b['deadline']) ? $b['deadline'] : '');
    $cutoff   = parse_datetime(isset($b['cutoff']) ? $b['cutoff'] : '');
    $status   = field_str($b, 'status', 10);
    if ($status === '') {
        $status = 'open';
    }

    if (!in_array($freq, FREQUENCIES, true)) {
        fail(400, 'Choose a valid frequency (Monthly, Weekly, Yearly, or Normal).');
    }
    if (!$deadline) {
        fail(400, 'Please enter a valid on-time deadline.');
    }
    if (!$cutoff) {
        fail(400, 'Please enter a valid hard cut-off.');
    }
    if ($cutoff < $deadline) {
        fail(400, 'The hard cut-off cannot be earlier than the on-time deadline.');
    }
    if (!in_array($status, ['open', 'closed'], true)) {
        fail(400, 'Status must be open or closed.');
    }
    $endDate = null;
    if (in_array($freq, RECURRING_FREQUENCIES, true)) {
        $endDate = field_str($b, 'recurrenceEndDate', 10, 'Recurring ending date');
        $parsedEnd = DateTimeImmutable::createFromFormat('!Y-m-d', $endDate);
        if (!$parsedEnd || $parsedEnd->format('Y-m-d') !== $endDate) fail(400, 'Select a valid recurring event ending date.');
        if ($endDate < substr($deadline, 0, 10)) fail(400, 'The recurring ending date cannot be earlier than the first activity deadline.');
    }

    $ids = isset($b['barangayIds']) && is_array($b['barangayIds']) ? array_values(array_unique(array_map('intval', $b['barangayIds']))) : [];
    if (!$ids) {
        fail(400, 'Select at least one barangay.');
    }
    $found = (int)q_val('SELECT COUNT(*) FROM barangays WHERE id IN (' . placeholders(count($ids)) . ')', $ids);
    if ($found !== count($ids)) {
        fail(400, 'One of the selected barangays does not exist.');
    }

    return ['title' => $title, 'description' => $desc, 'frequency' => $freq, 'period' => $period,
            'deadline' => $deadline, 'cutoff' => $cutoff, 'status' => $status, 'barangayIds' => $ids, 'recurrenceEndDate' => $endDate];
}
