<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

// --- Admin Auth Guard ---
$currentUser = requireRole(['admin'], 'Nur Administratoren dürfen Benutzer verwalten.');
$currentUserId = (int)$currentUser['id'];
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$validRoles = ['admin', 'coach', 'athlete'];

// GET ?action=list -> List all users (without password hashes)
if ($action === 'list' && $method === 'GET') {
    $stmt = $pdo->query('SELECT id, username, display_name, role, created_at FROM users ORDER BY username ASC');
    echo json_encode(['users' => $stmt->fetchAll(PDO::FETCH_ASSOC)], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST ?action=save -> Create or update user
if ($action === 'save' && $method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $id          = !empty($input['id']) ? (int)$input['id'] : null;
    $username    = trim((string)($input['username'] ?? ''));
    $displayName = trim((string)($input['display_name'] ?? ''));
    $role        = (string)($input['role'] ?? 'athlete');
    $password    = (string)($input['password'] ?? '');

    if ($username === '' || $displayName === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Benutzername und Anzeigename sind Pflichtfelder.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if (!in_array($role, $validRoles, true)) {
        http_response_code(400);
        echo json_encode(['error' => 'Ungültige Rolle.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($id === null) {
        // Create new user
        if (strlen($password) < 6) {
            http_response_code(400);
            echo json_encode(['error' => 'Das Passwort muss mindestens 6 Zeichen lang sein.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $check = $pdo->prepare('SELECT id FROM users WHERE username = ? LIMIT 1');
        $check->execute([$username]);
        if ($check->fetch()) {
            http_response_code(409);
            echo json_encode(['error' => 'Dieser Benutzername existiert bereits.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $hash = password_hash($password, PASSWORD_BCRYPT);
        $stmt = $pdo->prepare('INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)');
        $stmt->execute([$username, $displayName, $hash, $role]);

        echo json_encode(['ok' => true, 'id' => (int)$pdo->lastInsertId()], JSON_UNESCAPED_UNICODE);
        exit;
    } else {
        // Update existing user
        $existing = $pdo->prepare('SELECT id FROM users WHERE id = ? LIMIT 1');
        $existing->execute([$id]);
        if (!$existing->fetch()) {
            http_response_code(404);
            echo json_encode(['error' => 'Benutzer nicht gefunden.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        if ($id === $currentUserId && $role !== 'admin') {
            http_response_code(400);
            echo json_encode(['error' => 'Du kannst dir nicht selbst die Admin-Rolle entziehen.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        $dupCheck = $pdo->prepare('SELECT id FROM users WHERE username = ? AND id <> ? LIMIT 1');
        $dupCheck->execute([$username, $id]);
        if ($dupCheck->fetch()) {
            http_response_code(409);
            echo json_encode(['error' => 'Dieser Benutzername existiert bereits.'], JSON_UNESCAPED_UNICODE);
            exit;
        }

        if ($password !== '') {
            if (strlen($password) < 6) {
                http_response_code(400);
                echo json_encode(['error' => 'Das neue Passwort muss mindestens 6 Zeichen lang sein.'], JSON_UNESCAPED_UNICODE);
                exit;
            }
            $hash = password_hash($password, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare('UPDATE users SET username = ?, display_name = ?, role = ?, password_hash = ? WHERE id = ?');
            $stmt->execute([$username, $displayName, $role, $hash, $id]);
        } else {
            $stmt = $pdo->prepare('UPDATE users SET username = ?, display_name = ?, role = ? WHERE id = ?');
            $stmt->execute([$username, $displayName, $role, $id]);
        }

        echo json_encode(['ok' => true, 'id' => $id], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

// DELETE ?action=delete&id=... -> Delete user
if ($action === 'delete' && $method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);

    if ($id <= 0) {
        http_response_code(400);
        echo json_encode(['error' => 'Ungültige Benutzer-ID.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    if ($id === $currentUserId) {
        http_response_code(400);
        echo json_encode(['error' => 'Du kannst deinen eigenen Account nicht löschen.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('DELETE FROM users WHERE id = ?');
    $stmt->execute([$id]);

    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['error' => 'Unbekannte Aktion.'], JSON_UNESCAPED_UNICODE);