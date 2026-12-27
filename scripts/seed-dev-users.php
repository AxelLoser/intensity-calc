<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'CLI only.']);
    exit(1);
}

require_once __DIR__ . '/../api/db.php';

$force = in_array('--force', $argv ?? [], true);
$dbHost = getenv('DB_HOST') ?: '';
if (!$force && $dbHost !== 'db' && $dbHost !== '127.0.0.1' && $dbHost !== 'localhost') {
    fwrite(STDERR, "Refusing to seed non-local database without --force.\n");
    exit(1);
}

$users = [
    [
        'username'     => getenv('TEST_ADMIN_USER') ?: 'admin',
        'display_name' => 'Test Admin',
        'password'     => getenv('TEST_ADMIN_PASS') ?: 'admin123',
        'role'         => 'admin',
    ],
    [
        'username'     => getenv('TEST_COACH_USER') ?: 'coach',
        'display_name' => 'Test Coach',
        'password'     => getenv('TEST_COACH_PASS') ?: 'coach123',
        'role'         => 'coach',
    ],
    [
        'username'     => getenv('TEST_ATHLETE_USER') ?: 'athlete',
        'display_name' => 'Test Athlete',
        'password'     => getenv('TEST_ATHLETE_PASS') ?: 'athlete123',
        'role'         => 'athlete',
    ],
];

$selectStmt = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
$insertStmt = $pdo->prepare('INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)');
$updateStmt = $pdo->prepare('UPDATE users SET display_name = ?, password_hash = ?, role = ? WHERE id = ?');

foreach ($users as $u) {
    $hash = password_hash($u['password'], PASSWORD_BCRYPT);
    $selectStmt->execute([$u['username']]);
    $existing = $selectStmt->fetch();

    if ($existing) {
        $updateStmt->execute([$u['display_name'], $hash, $u['role'], (int)$existing['id']]);
        echo "Updated user: {$u['username']} ({$u['role']})\n";
    } else {
        $insertStmt->execute([$u['username'], $u['display_name'], $hash, $u['role']]);
        echo "Created user: {$u['username']} ({$u['role']})\n";
    }
}

echo "Dev/test user seed complete.\n";
