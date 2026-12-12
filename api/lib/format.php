<?php
/** JSON shapes shared by several routes (dashboard, requirements, submissions). */

/** Base SELECT for submissions with their activity, barangay and submitter. */
function submission_select()
{
    return "SELECT s.*, a.title AS activity_title, a.period_label, a.frequency, a.deadline_at, a.cutoff_at,
                   b.name AS barangay, u.full_name AS submitter_name, u.username AS submitter_username
            FROM submissions s
            JOIN activities a ON a.id = s.activity_id
            JOIN barangays  b ON b.id = s.barangay_id
            LEFT JOIN users u ON u.id = s.submitted_by";
}

function latest_activity_time(array $r)
{
    $times = array_filter([$r['sent_to_captain_at'], $r['captain_reviewed_at'], $r['dilg_reviewed_at']]);
    return $times ? max($times) : $r['submitted_at'];
}

function submission_json(array $r)
{
    return [
        'id'                => (int)$r['id'],
        'activityId'        => (int)$r['activity_id'],
        'activity'          => $r['activity_title'],
        'period'            => $r['period_label'],
        'frequency'         => $r['frequency'],
        'deadline'          => $r['deadline_at'],
        'cutoff'            => $r['cutoff_at'],
        'barangayId'        => (int)$r['barangay_id'],
        'barangay'          => $r['barangay'],
        'fileName'          => $r['file_name'],
        'fileSize'          => (int)$r['file_size'],
        'notes'             => $r['notes'],
        'status'            => $r['status'],
        'statusLabel'       => STATUS_LABELS[$r['status']],
        'captainRemarks'    => $r['captain_remarks'],
        'dilgRemarks'       => $r['dilg_remarks'],
        'submittedAt'       => $r['submitted_at'],
        'sentAt'            => $r['sent_to_captain_at'],
        'captainReviewedAt' => $r['captain_reviewed_at'],
        'dilgReviewedAt'    => $r['dilg_reviewed_at'],
        'updatedAt'         => latest_activity_time($r),
        'timing'            => $r['submitted_at'] <= $r['deadline_at'] ? 'on_time' : 'late',
        'submittedBy'       => $r['submitter_name'] ?: $r['submitter_username'],
    ];
}

/** One assignment as a barangay user sees it (an activity plus that barangay's report, if any). */
function requirement_json(array $row, $now = null)
{
    $now   = $now ?: now_sql();
    $stage = barangay_stage($row, $now);
    $has   = !empty($row['submission_id']);
    $last  = null;
    if ($has) {
        $last = latest_activity_time([
            'sent_to_captain_at'  => $row['sent_to_captain_at'],
            'captain_reviewed_at' => $row['captain_reviewed_at'],
            'dilg_reviewed_at'    => $row['dilg_reviewed_at'],
            'submitted_at'        => $row['submitted_at'],
        ]);
    }
    return [
        'activityId'     => (int)$row['activity_id'],
        'title'          => $row['title'],
        'description'    => $row['description'],
        'attachmentName' => $row['attachment_name'] ?? null,
        'frequency'      => $row['frequency'],
        'period'         => $row['period_label'],
        'deadline'       => $row['deadline_at'],
        'cutoff'         => $row['cutoff_at'],
        'activityStatus' => $row['activity_status'],
        'ended'          => activity_ended($row, $now),
        'dueSoon'        => is_due_soon($row, $now),
        'submissionId'   => $has ? (int)$row['submission_id'] : null,
        'status'         => $row['sub_status'],
        'statusLabel'    => $stage['label'],
        'group'          => $stage['group'],
        'canSubmit'      => $stage['canSubmit'],
        'willBeLate'     => $stage['willBeLate'],
        'fileName'       => $has ? $row['file_name'] : null,
        'notes'          => $has ? $row['notes'] : null,
        'captainRemarks' => $has ? $row['captain_remarks'] : null,
        'dilgRemarks'    => $has ? $row['dilg_remarks'] : null,
        'submittedAt'    => $has ? $row['submitted_at'] : null,
        'sentAt'         => $has ? $row['sent_to_captain_at'] : null,
        'updatedAt'      => $last,
        'timing'         => $has ? submission_timing($row) : null,
    ];
}

/** Published updates visible to a barangay account, newest first. $limit 0 = all. */
function updates_for_barangay($barangayId, $limit = 0)
{
    $sql = "SELECT u.id FROM updates u
            WHERE u.status = 'published' AND u.for_barangays = 1
              AND ( NOT EXISTS (SELECT 1 FROM update_recipients r WHERE r.update_id = u.id)
                    OR EXISTS (SELECT 1 FROM update_recipients r WHERE r.update_id = u.id AND r.barangay_id = ?) )
            ORDER BY u.published_at DESC, u.id DESC" . ($limit > 0 ? ' LIMIT ' . (int)$limit : '');
    $ids = array_column(q_all($sql, [(int)$barangayId]), 'id');
    return $ids ? load_updates($ids) : [];
}

/** Load full update records (with recipients) for the given ids, preserving the order given. */
function load_updates(array $ids)
{
    if (!$ids) {
        return [];
    }
    $ids  = array_map('intval', $ids);
    $rows = q_all('SELECT u.*, x.full_name AS author FROM updates u LEFT JOIN users x ON x.id = u.created_by
                   WHERE u.id IN (' . placeholders(count($ids)) . ')', $ids);
    $byId = [];
    foreach ($rows as $r) {
        $byId[(int)$r['id']] = $r;
    }
    $recipients = [];
    foreach (q_all('SELECT update_id, barangay_id FROM update_recipients WHERE update_id IN (' . placeholders(count($ids)) . ')', $ids) as $r) {
        $recipients[(int)$r['update_id']][] = (int)$r['barangay_id'];
    }
    $out = [];
    foreach ($ids as $id) {
        if (!isset($byId[$id])) continue;
        $r   = $byId[$id];
        $rec = isset($recipients[$id]) ? $recipients[$id] : [];
        $out[] = [
            'id'             => $id,
            'title'          => $r['title'],
            'body'           => $r['body'],
            'forBarangays'   => (bool)$r['for_barangays'],
            'forPublic'      => (bool)$r['for_public'],
            'recipients'     => $rec,
            'targeted'       => count($rec) > 0,
            'status'         => $r['status'],
            'attachmentName' => $r['attachment_name'],
            'publishedAt'    => $r['published_at'],
            'createdAt'      => $r['created_at'],
            'issuedBy'       => 'DILG Municipal Office - Talisay, Camarines Norte',
        ];
    }
    return $out;
}
