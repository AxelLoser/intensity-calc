<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';

startSecureSession();

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// GET ?action=me -> Check current login status
if ($action === 'me' && $method === 'GET') {
    if (!empty($_SESSION['user'])) {
        echo json_encode([
            'authenticated' => true,
            'user'          => $_SESSION['user'],
        ], JSON_UNESCAPED_UNICODE);
    } else {
        echo json_encode(['authenticated' => false], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

// POST ?action=login -> Authenticate user
if ($action === 'login' && $method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $username = trim((string)($input['username'] ?? ''));
    $password = (string)($input['password'] ?? '');

    if ($username === '' || $password === '') {
        http_response_code(400);
        echo json_encode(['error' => 'Bitte Benutzername und Passwort eingeben.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('SELECT id, username, display_name, password_hash, role FROM users WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user || !password_verify($password, $user['password_hash'])) {
        http_response_code(401);
        echo json_encode(['error' => 'Benutzername oder Passwort ungültig.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // Prevent session fixation
    session_regenerate_id(true);

    $_SESSION['user'] = [
        'id'           => (int)$user['id'],
        'username'     => $user['username'],
        'display_name' => $user['display_name'],
        'role'         => $user['role'],
    ];

    echo json_encode([
        'authenticated' => true,
        'user'          => $_SESSION['user'],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

// POST ?action=logout -> Destroy session
if ($action === 'logout' && $method === 'POST') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }
    session_destroy();

    echo json_encode(['authenticated' => false], JSON_UNESCAPED_UNICODE);
    exit;
}

http_response_code(400);
echo json_encode(['error' => 'Unbekannte Auth-Aktion.'], JSON_UNESCAPED_UNICODE);