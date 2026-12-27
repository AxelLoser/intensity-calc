<?php
$configPath = __DIR__ . '/config.php';
$config = file_exists($configPath) ? require $configPath : [];

$dbHost = getenv('DB_HOST') ?: ($config['db_host'] ?? '');
$dbName = getenv('DB_NAME') ?: ($config['db_name'] ?? '');
$dbUser = getenv('DB_USER') ?: ($config['db_user'] ?? '');
$dbPass = getenv('DB_PASS') ?: ($config['db_pass'] ?? '');

try {
    $pdo = new PDO(
        "mysql:host={$dbHost};dbname={$dbName};charset=utf8mb4",
        $dbUser,
        $dbPass,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]
    );
} catch (PDOException $e) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => 'Database connection failed']);
    exit;
}