<?php
/**
 * Announcements.
 *   GET    updates              super admin: everything; barangay accounts: published ones meant for them
 *   POST   updates              super admin (multipart or JSON)
 *   PUT    updates/:id          super admin
 *   DELETE updates/:id          super admin
 *   GET    updates/:id/file     attachment download (anyone who may see the update)
 */

function route_updates($method, array $p)
{
    $user = require_login();

    if ($method === 'GET' && count($p) === 0) {
        if ($user['role'] === 'super-admin') {
            $ids = array_column(q_all('SELECT id FROM updates ORDER BY COALESCE(published_at, created_at) DESC, id DESC'), 'id');
            json_out(load_updates($ids));
        }
        json_out(updates_for_barangay($user['barangay_id']));
    }

    if ($method === 'POST' && count($p) === 0) {
        require_login(['super-admin']);
        save_update(null, $user);
    }

    if (count($p) >= 1) {
        $id  = route_id($p[0]);
        $row = q_one('SELECT * FROM updates WHERE id = ?', [$id]);
        if (!$row) {
            fail(404, 'Announcement not found.');
        }
        if ($method === 'GET' && count($p) === 2 && $p[1] === 'file') {
            if ($user['role'] !== 'super-admin') {
                $visible = array_column(updates_for_barangay($user['barangay_id']), 'id');
                if (!in_array($id, $visible, true)) {
                    fail(404, 'Announcement not found.');
                }
            }
            send_stored_file($row['attachment_path'], (string)$row['attachment_name'], !empty($_GET['inline']));
        }
        if ($method === 'PUT' && count($p) === 1) {
            require_login(['super-admin']);
            save_update($row, $user);
        }
        if ($method === 'DELETE' && count($p) === 1) {
            require_login(['super-admin']);
            q('DELETE FROM updates WHERE id = ?', [$id]);
            delete_stored_file($row['attachment_path']);
            json_out(['message' => 'Announcement deleted.']);
        }
    }
}

function save_update($existing, $user)
{
    $b      = read_body();
    $title  = field_required($b, 'title', 200, 'Title');
    $text   = field_required($b, 'body', 10000, 'Message');
    $forB   = field_bool($b, 'forBarangays');
    $forP   = field_bool($b, 'forPublic');
    $status = field_str($b, 'status', 10);
    if (!in_array($status, ['draft', 'published'], true)) {
        fail(400, 'Status must be draft or published.');
    }
    if (!$forB && !$forP) {
        fail(400, 'Choose at least one audience (barangay accounts or public viewers).');
    }

    $rec = [];
    if ($forB && isset($b['recipients']) && $b['recipients'] !== '' && $b['recipients'] !== []) {
        $raw = is_array($b['recipients']) ? $b['recipients'] : explode(',', (string)$b['recipients']);
        $rec = array_values(array_unique(array_filter(array_map('intval', $raw))));
        if ($rec) {
            $found = (int)q_val('SELECT COUNT(*) FROM barangays WHERE id IN (' . placeholders(count($rec)) . ')', $rec);
            if ($found !== count($rec)) {
                fail(400, 'One of the selected barangays does not exist.');
            }
        }
    }

    $file   = store_upload('file', false);
    $remove = field_bool($b, 'removeAttachment');
    $now    = now_sql();
    $pdo    = db();
    $pdo->beginTransaction();

    if ($existing) {
        $attName = $existing['attachment_name'];
        $attPath = $existing['attachment_path'];
        if ($file) {
            $attName = $file['name']; $attPath = $file['path'];
        } elseif ($remove) {
            $attName = null; $attPath = null;
        }
        $published = $status === 'published' ? ($existing['published_at'] ?: $now) : null;
        q('UPDATE updates SET title = ?, body = ?, for_barangays = ?, for_public = ?, status = ?,
                  attachment_name = ?, attachment_path = ?, published_at = ? WHERE id = ?',
            [$title, $text, (int)$forB, (int)$forP, $status, $attName, $attPath, $published, $existing['id']]);
        $id = (int)$existing['id'];
        q('DELETE FROM update_recipients WHERE update_id = ?', [$id]);
    } else {
        q('INSERT INTO updates (title, body, for_barangays, for_public, status, attachment_name, attachment_path, created_by, published_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$title, $text, (int)$forB, (int)$forP, $status, $file ? $file['name'] : null, $file ? $file['path'] : null,
             $user['id'], $status === 'published' ? $now : null]);
        $id = (int)$pdo->lastInsertId();
    }
    foreach ($rec as $bid) {
        q('INSERT INTO update_recipients (update_id, barangay_id) VALUES (?, ?)', [$id, $bid]);
    }
    $pdo->commit();

    // Remove the old attachment only after the database change succeeded.
    if ($existing && ($file || $remove) && $existing['attachment_path']) {
        delete_stored_file($existing['attachment_path']);
    }
    json_out(['id' => $id, 'message' => $status === 'published' ? 'Announcement published.' : 'Draft saved.'], $existing ? 200 : 201);
}
