<?php
/**
 * Activity recurrence engine for SUBAYBAY.
 *
 * Standardized Event Type / Frequency options (in exact order):
 *   1. MONTHLY - repeats every month based on scheduled date (handles month-end & leap years)
 *   2. WEEKLY  - repeats every 7 days based on scheduled date
 *   3. YEARLY  - repeats every year based on scheduled date (handles Feb 29 / leap years)
 *   4. NORMAL  - one-time event; never auto-repeats
 */

const ACTIVITY_FREQUENCIES = ['MONTHLY', 'WEEKLY', 'YEARLY', 'NORMAL'];
const RECURRING_FREQUENCIES = ['MONTHLY', 'WEEKLY', 'YEARLY'];

function ensure_recurrence_schema()
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    try {
        $cols = [];
        foreach (q_all('SHOW COLUMNS FROM activities') as $c) {
            $cols[$c['Field']] = $c;
        }

        if (isset($cols['frequency']) && strpos((string)$cols['frequency']['Type'], "'NORMAL'") === false) {
            db()->exec("ALTER TABLE activities MODIFY COLUMN frequency ENUM('MONTHLY','WEEKLY','YEARLY','NORMAL','QUARTERLY','SEMI-ANNUAL','ANNUAL') NOT NULL");
            db()->exec("UPDATE activities SET frequency = 'YEARLY' WHERE frequency = 'ANNUAL'");
            db()->exec("UPDATE activities SET frequency = 'NORMAL' WHERE frequency IN ('QUARTERLY', 'SEMI-ANNUAL')");
            db()->exec("ALTER TABLE activities MODIFY COLUMN frequency ENUM('MONTHLY','WEEKLY','YEARLY','NORMAL') NOT NULL");
        }

        if (!isset($cols['recurrence_parent_id'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN recurrence_parent_id INT UNSIGNED NULL AFTER status');
        }
        if (!isset($cols['recurrence_anchor_day'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN recurrence_anchor_day TINYINT UNSIGNED NULL AFTER recurrence_parent_id');
        }
        if (!isset($cols['recurrence_next_created'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN recurrence_next_created TINYINT(1) NOT NULL DEFAULT 0 AFTER recurrence_anchor_day');
        }
        if (!isset($cols['is_cancelled'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN is_cancelled TINYINT(1) NOT NULL DEFAULT 0 AFTER recurrence_next_created');
        }
        if (!isset($cols['recurrence_end_date'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN recurrence_end_date DATE NULL AFTER recurrence_anchor_day');
        }

        if (!isset($cols['attachment_name'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN attachment_name VARCHAR(255) NULL');
        }
        if (!isset($cols['attachment_path'])) {
            db()->exec('ALTER TABLE activities ADD COLUMN attachment_path CHAR(32) NULL');
        }

        $indexes = array_column(q_all('SHOW INDEX FROM activities'), 'Key_name');
        if (!in_array('uq_activity_recurrence', $indexes, true)) {
            db()->exec('ALTER TABLE activities ADD UNIQUE KEY uq_activity_recurrence (recurrence_parent_id, deadline_at)');
        }
    } catch (Throwable $e) {
        error_log('[SUBAYBAY] Recurrence schema check failed: ' . $e->getMessage());
    }
}

function compute_next_occurrence($deadlineSql, $cutoffSql, $frequency, $anchorDay = null)
{
    $freq = strtoupper((string)$frequency);
    if (!in_array($freq, RECURRING_FREQUENCIES, true)) {
        return null;
    }

    $tz       = new DateTimeZone(cfg('timezone', 'Asia/Manila'));
    $deadline = new DateTimeImmutable($deadlineSql, $tz);
    $cutoff   = new DateTimeImmutable($cutoffSql, $tz);
    $diffSec  = max(0, $cutoff->getTimestamp() - $deadline->getTimestamp());

    $day  = $anchorDay ? (int)$anchorDay : (int)$deadline->format('j');
    $time = $deadline->format('H:i:s');

    if ($freq === 'WEEKLY') {
        $nextDeadline = $deadline->modify('+7 days');
        $periodLabel  = 'Week of ' . $nextDeadline->format('M j, Y');
    } elseif ($freq === 'MONTHLY') {
        $year  = (int)$deadline->format('Y');
        $month = (int)$deadline->format('n') + 1;
        if ($month > 12) {
            $month = 1;
            $year++;
        }
        $daysInMonth  = (int)(new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month), $tz))->format('t');
        $targetDay    = min($day, $daysInMonth);
        $nextDeadline = new DateTimeImmutable(sprintf('%04d-%02d-%02d %s', $year, $month, $targetDay, $time), $tz);
        $periodLabel  = $nextDeadline->format('F Y');
    } elseif ($freq === 'YEARLY') {
        $year         = (int)$deadline->format('Y') + 1;
        $month        = (int)$deadline->format('n');
        $daysInMonth  = (int)(new DateTimeImmutable(sprintf('%04d-%02d-01', $year, $month), $tz))->format('t');
        $targetDay    = min($day, $daysInMonth);
        $nextDeadline = new DateTimeImmutable(sprintf('%04d-%02d-%02d %s', $year, $month, $targetDay, $time), $tz);
        $periodLabel  = $nextDeadline->format('Y');
    } else {
        return null;
    }

    $nextCutoff = $nextDeadline->modify('+' . $diffSec . ' seconds');

    return [
        'deadline' => $nextDeadline->format('Y-m-d H:i:s'),
        'cutoff'   => $nextCutoff->format('Y-m-d H:i:s'),
        'period'   => $periodLabel,
    ];
}

/** End date is inclusive, measured against the scheduled on-time deadline. */
function recurrence_allows_occurrence($deadline, $endDate)
{
    return !$endDate || substr($deadline, 0, 10) <= $endDate;
}

function process_recurring_activities()
{
    static $ran = false;
    if ($ran) {
        return;
    }
    $ran = true;

    ensure_recurrence_schema();

    $now = now_sql();
    $maxRounds = 24;

    for ($round = 0; $round < $maxRounds; $round++) {
        $due = q_all(
            "SELECT id FROM activities
             WHERE frequency IN ('MONTHLY', 'WEEKLY', 'YEARLY')
               AND status = 'open'
               AND is_cancelled = 0
               AND recurrence_next_created = 0
               AND cutoff_at < ?
             ORDER BY cutoff_at ASC, id ASC",
            [$now]
        );
        if (!$due) {
            break;
        }

        $createdAny = false;
        $pdo = db();

        foreach ($due as $item) {
            $sourceId = (int)$item['id'];
            try {
                $pdo->beginTransaction();

                $src = q_one('SELECT * FROM activities WHERE id = ? FOR UPDATE', [$sourceId]);
                if (
                    !$src ||
                    !in_array($src['frequency'], RECURRING_FREQUENCIES, true) ||
                    $src['status'] !== 'open' ||
                    (int)$src['is_cancelled'] === 1 ||
                    (int)$src['recurrence_next_created'] === 1 ||
                    $src['cutoff_at'] >= $now
                ) {
                    $pdo->rollBack();
                    continue;
                }

                $rootId    = $src['recurrence_parent_id'] ? (int)$src['recurrence_parent_id'] : (int)$src['id'];
                $anchorDay = $src['recurrence_anchor_day']
                    ? (int)$src['recurrence_anchor_day']
                    : (int)date('j', strtotime($src['deadline_at']));

                $next = compute_next_occurrence($src['deadline_at'], $src['cutoff_at'], $src['frequency'], $anchorDay);
                if (!$next || !recurrence_allows_occurrence($next['deadline'], $src['recurrence_end_date'] ?? null)) {
                    q('UPDATE activities SET recurrence_next_created = 1 WHERE id = ?', [$sourceId]);
                    $pdo->commit();
                    continue;
                }

                $exists = q_one(
                    'SELECT id FROM activities WHERE (recurrence_parent_id = ? OR id = ?) AND deadline_at = ?',
                    [$rootId, $rootId, $next['deadline']]
                );

                if (!$exists) {
                    q(
                        'INSERT INTO activities
                            (title, description, attachment_name, attachment_path, frequency, period_label, deadline_at, cutoff_at, status,
                             recurrence_parent_id, recurrence_anchor_day, recurrence_end_date, recurrence_next_created, is_cancelled, created_by)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)',
                        [
                            $src['title'],
                            $src['description'],
                            $src['attachment_name'],
                            $src['attachment_path'],
                            $src['frequency'],
                            $next['period'],
                            $next['deadline'],
                            $next['cutoff'],
                            'open',
                            $rootId,
                            $anchorDay,
                            $src['recurrence_end_date'] ?? null,
                            $src['created_by'],
                        ]
                    );
                    $newId = (int)$pdo->lastInsertId();

                    $barangays = q_all('SELECT barangay_id FROM activity_barangays WHERE activity_id = ?', [$sourceId]);
                    foreach ($barangays as $b) {
                        q('INSERT IGNORE INTO activity_barangays (activity_id, barangay_id) VALUES (?, ?)', [$newId, (int)$b['barangay_id']]);
                    }
                    $createdAny = true;
                }

                q('UPDATE activities SET recurrence_next_created = 1, recurrence_anchor_day = ? WHERE id = ?', [$anchorDay, $sourceId]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                error_log('[SUBAYBAY] Recurrence processing error for activity #' . $sourceId . ': ' . $e->getMessage());
            }
        }

        if (!$createdAny) {
            break;
        }
    }
}
