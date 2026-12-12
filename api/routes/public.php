<?php
/**
 * Routes anyone can call without signing in (the public viewer page).
 *   GET barangays
 *   GET public/roster?term=2023-2026[&barangayId=8]
 *   GET public/updates
 *   GET public/updates/:id/file
 *   GET public/rankings?month=YYYY-MM
 * Only deliberately public information is returned here.
 */

require_once __DIR__ . '/officials.php';   // official_json(), officials_order_sql()

function route_barangays($method, array $p)
{
    if ($method === 'GET' && count($p) === 0) {
        json_out(array_map(function ($r) {
            return ['id' => (int)$r['id'], 'name' => $r['name']];
        }, q_all('SELECT id, name FROM barangays ORDER BY name')));
    }
}

function route_public($method, array $p)
{
    if ($method !== 'GET' || count($p) === 0) {
        return;
    }
    switch ($p[0]) {
        case 'office':
            // Only the municipal office's public contact fields.
            $office = q_one("SELECT full_name AS name, email FROM users WHERE role = 'super-admin' AND status = 'active' ORDER BY id LIMIT 1");
            json_out($office ?: null);
            break;
        case 'roster':    public_roster();      break;
        case 'officials': public_officials($p); break;
        case 'updates':   public_updates($p);   break;
        case 'rankings':  public_rankings();    break;
    }
}

function public_roster()
{
    $terms = array_column(q_all('SELECT DISTINCT term_range FROM officials ORDER BY term_range DESC'), 'term_range');
    $term  = isset($_GET['term']) ? str_replace("\u{2013}", '-', (string)$_GET['term']) : '';
    if (!in_array($term, $terms, true)) {
        $term = $terms ? $terms[0] : '';
    }
    $where = 'o.term_range = ?';
    $args  = [$term];
    if (!empty($_GET['barangayId'])) {
        $where .= ' AND o.barangay_id = ?';
        $args[] = (int)$_GET['barangayId'];
    } else {
        $where .= " AND o.position = 'Barangay Captain'";   // overview = the 15 captains
    }
    $rows = $term === '' ? [] : q_all('SELECT o.*, b.name AS barangay FROM officials o JOIN barangays b ON b.id = o.barangay_id
                                       WHERE ' . $where . ' ' . officials_order_sql(), $args);
    json_out(['terms' => $terms, 'term' => $term, 'officials' => array_map('official_json', $rows)]);
}

function public_officials(array $p)
{
    if (count($p) === 3 && $p[2] === 'photo') {
        $id  = route_id($p[1]);
        $row = q_one('SELECT photo_path, photo_name FROM officials WHERE id = ? AND photo_path IS NOT NULL', [$id]);
        if (!$row || empty($row['photo_path'])) {
            fail(404, 'Photo not found.');
        }
        send_stored_file($row['photo_path'], $row['photo_name'] ?: 'official-photo.jpg', true);
    }
}

function public_updates(array $p)
{
    $sql = "SELECT id FROM updates WHERE status = 'published' AND for_public = 1 ORDER BY published_at DESC, id DESC";
    if (count($p) === 1) {
        json_out(load_updates(array_column(q_all($sql), 'id')));
    }
    if (count($p) === 3 && $p[2] === 'file') {
        $id  = route_id($p[1]);
        $row = q_one("SELECT * FROM updates WHERE id = ? AND status = 'published' AND for_public = 1", [$id]);
        if (!$row) {
            fail(404, 'Announcement not found.');
        }
        send_stored_file($row['attachment_path'], (string)$row['attachment_name'], !empty($_GET['inline']));
    }
}

function public_rankings()
{
    $month = isset($_GET['month']) ? (string)$_GET['month'] : '';
    if ($month !== '' && !preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $month)) {
        fail(400, 'Month must look like 2026-11.');
    }
    $out = [];
    // An empty filter matches the default Super Admin rankings exactly.
    $filters = $month === '' ? [] : ['deadlineMonth' => $month];
    foreach (rank_barangays($filters) as $r) {
        $out[] = [
            'rank' => $r['rank'], 'barangay' => $r['name'],
            'points' => $r['points'], 'possible' => $r['possible'],
            'compliance' => $r['compliance'],
        ];
    }
    json_out(['month' => $month, 'rankings' => $out]);
}
