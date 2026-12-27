<?php
declare(strict_types=1);

function startSecureSession(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? null) == 443)
        || (strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https');

    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 7, // 7 days
        'path'     => '/',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    session_name('INTENSITY_SESS');
    session_start();
}

function requireAuth(): array
{
    startSecureSession();

    if (empty($_SESSION['user'])) {
        http_response_code(401);
        echo json_encode(['error' => 'Nicht angemeldet.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return $_SESSION['user'];
}

function requireRole(array $allowedRoles, string $errorMessage): array
{
    $user = requireAuth();

    if (!in_array($user['role'] ?? '', $allowedRoles, true)) {
        http_response_code(403);
        echo json_encode(['error' => $errorMessage], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return $user;
}
