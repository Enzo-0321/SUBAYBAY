<?php
/**
 * Barangay + SK officials.
 *   GET    officials            super admin: all barangays (optional ?barangayId=); captain/secretary: own barangay
 *   POST   officials            secretary
 *   PUT    officials/:id        secretary (own barangay only)
 *   DELETE officials/:id        secretary (own barangay only)
 */

const POSITIONS = ['Barangay Captain', 'Barangay Kagawad', 'Barangay Secretary', 'Barangay Treasurer',
                   'SK Chairperson', 'SK Kagawad', 'SK Secretary', 'SK Treasurer'];
const RANKED_POSITIONS = ['Barangay Kagawad', 'SK Kagawad'];

function official_json(array $r)
{
    return [
        'id'         => (int)$r['id'],
        'barangayId' => (int)$r['barangay_id'],
        'barangay'   => isset($r['barangay']) ? $r['barangay'] : null,
        'name'       => $r['full_name'],
        'position'   => $r['position'],
        'committee'  => $r['committee'],
        'rank'       => $r['rank_no'] !== null ? (int)$r['rank_no'] : null,
        'term'       => $r['term_range'],
        'phone'      => $r['phone'],
        'email'      => $r['email'],
        'hasPhoto'   => !empty($r['photo_path']),
        'photoName'  => isset($r['photo_name']) ? $r['photo_name'] : null,
        'photoVersion' => !empty($r['photo_path']) ? substr(hash('sha256', $r['photo_path']), 0, 16) : null,
    ];
}

/** Sorted the way a roster reads: captain, kagawads by rank, then the rest. */
function officials_order_sql()
{
    return "ORDER BY o.term_range DESC,
            FIELD(o.position, 'Barangay Captain','Barangay Kagawad','Barangay Secretary','Barangay Treasurer',
                              'SK Chairperson','SK Kagawad','SK Secretary','SK Treasurer'),
            COALESCE(o.rank_no, 99), o.full_name";
}

function route_officials($method, array $p)
{
    $user = require_login();

    if ($method === 'GET' && count($p) === 0) {
        $where = []; $args = [];
        if ($user['role'] === 'super-admin') {
            if (!empty($_GET['barangayId'])) { $where[] = 'o.barangay_id = ?'; $args[] = (int)$_GET['barangayId']; }
        } else {
            $where[] = 'o.barangay_id = ?'; $args[] = (int)$user['barangay_id'];
        }
        $rows = q_all('SELECT o.*, b.name AS barangay FROM officials o JOIN barangays b ON b.id = o.barangay_id'
            . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ' . officials_order_sql()
            . ($user['role'] === 'super-admin' ? ', b.name' : ''), $args);
        json_out(array_map('official_json', $rows));
    }

    if ($method === 'POST' && count($p) === 0) {
        require_login(['secretary']);
        $d     = validate_official(read_body(), (int)$user['barangay_id'], null);
        $photo = store_image_upload('photo', false);
        q('INSERT INTO officials (barangay_id, full_name, position, committee, rank_no, term_range, phone, email, photo_name, photo_path)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$user['barangay_id'], $d['name'], $d['position'], $d['committee'], $d['rank'], $d['term'],
             $d['phone'], $d['email'], $photo ? $photo['name'] : null, $photo ? $photo['path'] : null]);
        json_out(['id' => (int)db()->lastInsertId(), 'message' => 'Official added.'], 201);
    }

    if ($method === 'GET' && count($p) === 2 && $p[1] === 'photo') {
        $id  = route_id($p[0]);
        $row = ($user['role'] === 'super-admin')
            ? q_one('SELECT photo_path, photo_name FROM officials WHERE id = ?', [$id])
            : q_one('SELECT photo_path, photo_name FROM officials WHERE id = ? AND barangay_id = ?', [$id, $user['barangay_id']]);
        if (!$row || empty($row['photo_path'])) {
            fail(404, 'Photo not found.');
        }
        send_stored_file($row['photo_path'], $row['photo_name'] ?: 'official-photo.jpg', true);
    }

    if (count($p) === 1) {
        require_login(['secretary']);
        $id  = route_id($p[0]);
        $own = q_one('SELECT id, photo_name, photo_path FROM officials WHERE id = ? AND barangay_id = ?', [$id, $user['barangay_id']]);
        if (!$own) {
            fail(404, 'Official not found.');
        }
        if ($method === 'PUT') {
            $body      = read_body();
            $d         = validate_official($body, (int)$user['barangay_id'], $id);
            $photo     = store_image_upload('photo', false);
            $remove    = field_bool($body, 'removePhoto');
            $photoName = $own['photo_name'];
            $photoPath = $own['photo_path'];
            if ($photo) {
                $photoName = $photo['name'];
                $photoPath = $photo['path'];
            } elseif ($remove) {
                $photoName = null;
                $photoPath = null;
            }
            q('UPDATE officials SET full_name = ?, position = ?, committee = ?, rank_no = ?, term_range = ?,
                      phone = ?, email = ?, photo_name = ?, photo_path = ? WHERE id = ?',
                [$d['name'], $d['position'], $d['committee'], $d['rank'], $d['term'],
                 $d['phone'], $d['email'], $photoName, $photoPath, $id]);
            if (($photo || $remove) && !empty($own['photo_path'])) {
                delete_stored_file($own['photo_path']);
            }
            json_out(['message' => 'Official saved.']);
        }
        if ($method === 'DELETE') {
            q('DELETE FROM officials WHERE id = ?', [$id]);
            if (!empty($own['photo_path'])) {
                delete_stored_file($own['photo_path']);
            }
            json_out(['message' => 'Official removed.']);
        }
    }
}

function validate_official(array $b, $barangayId, $ignoreId)
{
    $name     = field_required($b, 'name', 120, 'Full name');
    $position = field_str($b, 'position', 40);
    $comm     = field_str($b, 'committee', 120);
    $term     = str_replace(["\u{2013}", "\u{2014}"], '-', field_str($b, 'term', 12));
    $phone    = field_str($b, 'phone', 40);
    $email    = field_str($b, 'email', 150);
    $rank     = isset($b['rank']) && $b['rank'] !== '' ? (int)$b['rank'] : null;

    if (!in_array($position, POSITIONS, true)) {
        fail(400, 'Choose a valid position.');
    }
    if (!preg_match('/^(\d{4})-(\d{4})$/', $term, $m) || (int)$m[2] <= (int)$m[1]) {
        fail(400, 'Term range must look like 2023-2026.');
    }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail(400, 'Please enter a valid email address.');
    }
    if ($phone !== '' && !preg_match('/^[0-9+()\-\s]{5,40}$/', $phone)) {
        fail(400, 'Contact number may only contain digits, spaces, + ( ) and -.');
    }
    if (in_array($position, RANKED_POSITIONS, true)) {
        if ($rank === null || $rank < 1 || $rank > 7) {
            fail(400, 'Kagawad rank must be a number from 1 to 7.');
        }
    } else {
        $rank = null;
    }

    // One captain/secretary/treasurer/chairperson per term, and one holder per kagawad rank.
    $sql  = 'SELECT full_name FROM officials WHERE barangay_id = ? AND term_range = ? AND position = ?';
    $args = [$barangayId, $term, $position];
    if ($rank !== null) { $sql .= ' AND rank_no = ?'; $args[] = $rank; }
    if ($ignoreId)      { $sql .= ' AND id <> ?';     $args[] = $ignoreId; }
    $clash = q_one($sql . ' LIMIT 1', $args);
    if ($clash) {
        fail(409, $rank !== null
            ? "{$position} rank {$rank} for {$term} is already held by {$clash['full_name']}."
            : "{$position} for {$term} is already held by {$clash['full_name']}.");
    }
    return ['name' => $name, 'position' => $position, 'committee' => $comm !== '' ? $comm : null, 'rank' => $rank,
            'term' => $term, 'phone' => $phone !== '' ? $phone : null, 'email' => $email !== '' ? $email : null];
}
