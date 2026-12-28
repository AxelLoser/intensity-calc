<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/session.php';

// --- Auth Guard ---
$currentUser = requireAuth();
$currentUserId = (int)($currentUser['id'] ?? 0);
$currentUserRole = (string)($currentUser['role'] ?? 'athlete');
$isCoachOrAdmin = in_array($currentUserRole, ['admin', 'coach'], true);
// --- End Auth Guard ---

require_once __DIR__ . '/db.php';

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$rawBody = file_get_contents('php://input');
$input = ($rawBody !== false && $rawBody !== '') ? (json_decode($rawBody, true) ?? []) : [];

function respond(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function emptyToNull(mixed $val): ?string
{
    if ($val === null) {
        return null;
    }
    $trimmed = trim((string)$val);
    return $trimmed !== '' ? $trimmed : null;
}

function parsePositiveInt(mixed $val): ?int
{
    if (is_int($val)) {
        return $val > 0 ? $val : null;
    }
    if (is_string($val) && ctype_digit(trim($val))) {
        $n = (int)trim($val);
        return $n > 0 ? $n : null;
    }
    return null;
}

function parseTargetSeconds(mixed $raw, string $label, float $min, float $max): ?float
{
    if ($raw === null || $raw === '') {
        return null;
    }

    if (is_int($raw) || is_float($raw)) {
        $num = (float)$raw;
    } elseif (is_string($raw)) {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }
        if (!preg_match('/^\d+(?:[.,]\d+)?$/', $trimmed)) {
            respond(['error' => "Ungültiger Zahlenwert für {$label}."], 400);
        }
        $num = (float)str_replace(',', '.', $trimmed);
    } else {
        respond(['error' => "Ungültiger Zahlenwert für {$label}."], 400);
    }

    if (!is_finite($num) || $num < $min || $num > $max) {
        respond(['error' => "Zielleistung {$label} muss zwischen {$min} und {$max} Sekunden liegen."], 400);
    }

    return round($num, 2);
}

function parseIsoDate(mixed $raw): string
{
    $str = emptyToNull($raw);
    if ($str === null) {
        return date('Y-m-d');
    }

    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $str, $m)) {
        respond(['error' => 'Ungültiges Datumsformat (erwartet JJJJ-MM-TT).'], 400);
    }

    if (!checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
        respond(['error' => 'Ungültiges Datum für das Erfassungsdatum.'], 400);
    }

    return $str;
}

function formatAthleteRow(array $row): array
{
    return [
        'id'             => (int)$row['id'],
        'name'           => (string)$row['name'],
        'training_group' => $row['training_group'] !== null ? (string)$row['training_group'] : null,
        'user_id'        => $row['user_id'] !== null ? (int)$row['user_id'] : null,
        'notes'          => $row['notes'] !== null ? (string)$row['notes'] : null,
        'created_at'     => (string)$row['created_at'],
        'updated_at'     => (string)$row['updated_at'],
    ];
}

function formatTargetTimeRow(array $row): array
{
    return [
        'id'          => (int)$row['id'],
        'athlete_id'  => (int)$row['athlete_id'],
        'period'      => (string)$row['period'],
        't60'         => $row['t60'] !== null ? (float)$row['t60'] : null,
        't100'        => $row['t100'] !== null ? (float)$row['t100'] : null,
        't200'        => $row['t200'] !== null ? (float)$row['t200'] : null,
        't400'        => $row['t400'] !== null ? (float)$row['t400'] : null,
        'recorded_at' => (string)$row['recorded_at'],
        'created_at'  => (string)$row['created_at'],
    ];
}

try {
    // 1. Fetch all athletes and target times (read access for admin, coach, athlete)
    if ($method === 'GET' && $action === 'all') {
        $athletes = array_map(
            'formatAthleteRow',
            $pdo->query('SELECT id, name, training_group, user_id, notes, created_at, updated_at FROM athletes ORDER BY name ASC, id ASC')->fetchAll()
        );

        $targetTimes = array_map(
            'formatTargetTimeRow',
            $pdo->query('SELECT id, athlete_id, period, t60, t100, t200, t400, recorded_at, created_at FROM target_times ORDER BY recorded_at DESC, id DESC')->fetchAll()
        );

        $assignableUsers = [];
        if ($isCoachOrAdmin) {
            $assignableUsers = array_map(
                static fn(array $u): array => [
                    'id'           => (int)$u['id'],
                    'username'     => (string)$u['username'],
                    'display_name' => (string)$u['display_name'],
                    'role'         => (string)$u['role'],
                ],
                $pdo->query('SELECT id, username, display_name, role FROM users ORDER BY display_name ASC, username ASC')->fetchAll()
            );
        }

        respond([
            'athletes'         => $athletes,
            'target_times'     => $targetTimes,
            'assignable_users' => $assignableUsers,
        ]);
    }

    // 2. Create or update an athlete (admin & coach: any; athlete: own linked profile only)
    if ($method === 'POST' && $action === 'save_athlete') {
        $hasId = array_key_exists('id', $input) && $input['id'] !== null && $input['id'] !== '';
        $id = $hasId ? parsePositiveInt($input['id']) : null;
        if ($hasId && $id === null) {
            respond(['error' => 'Ungültige Athleten-ID.'], 400);
        }

        $name = emptyToNull($input['name'] ?? null);
        if ($name === null) {
            respond(['error' => 'Bitte einen Namen für den Athleten eingeben.'], 400);
        }
        if (mb_strlen($name) > 120) {
            respond(['error' => 'Der Name darf maximal 120 Zeichen lang sein.'], 400);
        }

        $trainingGroup = emptyToNull($input['training_group'] ?? null);
        if ($trainingGroup !== null && mb_strlen($trainingGroup) > 100) {
            respond(['error' => 'Die Trainingsgruppe darf maximal 100 Zeichen lang sein.'], 400);
        }

        $notes = emptyToNull($input['notes'] ?? null);

        if ($isCoachOrAdmin) {
            $hasUserId = array_key_exists('user_id', $input) && $input['user_id'] !== null && $input['user_id'] !== '';
            $userId = $hasUserId ? parsePositiveInt($input['user_id']) : null;
            if ($hasUserId && $userId === null) {
                respond(['error' => 'Ungültige Benutzer-Zuordnung.'], 400);
            }
            if ($userId !== null) {
                $userStmt = $pdo->prepare('SELECT id FROM users WHERE id = ? LIMIT 1');
                $userStmt->execute([$userId]);
                if (!$userStmt->fetch()) {
                    respond(['error' => 'Der ausgewählte Benutzer existiert nicht.'], 400);
                }
            }
        } else {
            // Athletes can only create or edit their own linked profile; user_id is always forced server-side
            $userId = $currentUserId;
        }

        if ($id !== null) {
            $checkStmt = $pdo->prepare('SELECT id, user_id FROM athletes WHERE id = ? LIMIT 1');
            $checkStmt->execute([$id]);
            $existing = $checkStmt->fetch();
            if (!$existing) {
                respond(['error' => 'Athlet nicht gefunden.'], 404);
            }

            if (!$isCoachOrAdmin && (int)($existing['user_id'] ?? 0) !== $currentUserId) {
                respond(['error' => 'Du darfst nur dein eigenes Athletenprofil bearbeiten.'], 403);
            }

            $stmt = $pdo->prepare('
                UPDATE athletes
                SET name = ?, training_group = ?, user_id = ?, notes = ?
                WHERE id = ?
            ');
            $stmt->execute([$name, $trainingGroup, $userId, $notes, $id]);
        } else {
            if (!$isCoachOrAdmin) {
                $ownCheck = $pdo->prepare('SELECT id FROM athletes WHERE user_id = ? LIMIT 1');
                $ownCheck->execute([$currentUserId]);
                if ($ownCheck->fetch()) {
                    respond(['error' => 'Du hast bereits ein eigenes Athletenprofil angelegt.'], 403);
                }
            }

            $stmt = $pdo->prepare('
                INSERT INTO athletes (name, training_group, user_id, notes)
                VALUES (?, ?, ?, ?)
            ');
            $stmt->execute([$name, $trainingGroup, $userId, $notes]);
            $id = (int)$pdo->lastInsertId();
        }

        $fetchStmt = $pdo->prepare('SELECT id, name, training_group, user_id, notes, created_at, updated_at FROM athletes WHERE id = ? LIMIT 1');
        $fetchStmt->execute([$id]);
        respond(['athlete' => formatAthleteRow($fetchStmt->fetch())]);
    }

    // 3. Delete an athlete (admin & coach only; cascades target_times)
    if ($method === 'DELETE' && $action === 'delete_athlete') {
        requireRole(['admin', 'coach'], 'Nur Trainer und Administratoren dürfen Athletenprofile löschen.');

        $id = parsePositiveInt($_GET['id'] ?? null);
        if ($id === null) {
            respond(['error' => 'Ungültige Athleten-ID.'], 400);
        }

        $stmt = $pdo->prepare('DELETE FROM athletes WHERE id = ?');
        $stmt->execute([$id]);
        if ($stmt->rowCount() === 0) {
            respond(['error' => 'Athlet nicht gefunden.'], 404);
        }

        respond(['deleted' => $id]);
    }

    // 4. Create or update a target time entry (admin & coach: any; athlete: own linked athlete only)
    if ($method === 'POST' && $action === 'save_target_time') {
        $hasId = array_key_exists('id', $input) && $input['id'] !== null && $input['id'] !== '';
        $id = $hasId ? parsePositiveInt($input['id']) : null;
        if ($hasId && $id === null) {
            respond(['error' => 'Ungültige Zielzeiten-ID.'], 400);
        }

        $athleteId = parsePositiveInt($input['athlete_id'] ?? null);
        if ($athleteId === null) {
            respond(['error' => 'Bitte einen gültigen Athleten auswählen.'], 400);
        }

        $athleteCheck = $pdo->prepare('SELECT id, user_id FROM athletes WHERE id = ? LIMIT 1');
        $athleteCheck->execute([$athleteId]);
        $targetAthlete = $athleteCheck->fetch();
        if (!$targetAthlete) {
            respond(['error' => 'Athlet nicht gefunden.'], 404);
        }

        if (!$isCoachOrAdmin && (int)($targetAthlete['user_id'] ?? 0) !== $currentUserId) {
            respond(['error' => 'Du darfst nur Zielzeiten für dein eigenes Profil speichern.'], 403);
        }

        $period = emptyToNull($input['period'] ?? null) ?? 'Aktuelle Periode';
        if (mb_strlen($period) > 100) {
            respond(['error' => 'Die Periodenbezeichnung darf maximal 100 Zeichen lang sein.'], 400);
        }

        $recordedAt = parseIsoDate($input['recorded_at'] ?? null);
        $t60  = parseTargetSeconds($input['t60'] ?? null, '60m', 4.0, 30.0);
        $t100 = parseTargetSeconds($input['t100'] ?? null, '100m', 7.0, 40.0);
        $t200 = parseTargetSeconds($input['t200'] ?? null, '200m', 15.0, 80.0);
        $t400 = parseTargetSeconds($input['t400'] ?? null, '400m', 35.0, 180.0);

        if ($t60 === null && $t100 === null && $t200 === null && $t400 === null) {
            respond(['error' => 'Bitte mindestens eine Zielleistung (60m, 100m, 200m oder 400m) eingeben.'], 400);
        }

        if ($id !== null) {
            $checkStmt = $pdo->prepare('
                SELECT tt.id, a.user_id AS owner_user_id
                FROM target_times tt
                INNER JOIN athletes a ON a.id = tt.athlete_id
                WHERE tt.id = ?
                LIMIT 1
            ');
            $checkStmt->execute([$id]);
            $existingTarget = $checkStmt->fetch();
            if (!$existingTarget) {
                respond(['error' => 'Zielzeit-Eintrag nicht gefunden.'], 404);
            }

            if (!$isCoachOrAdmin && (int)($existingTarget['owner_user_id'] ?? 0) !== $currentUserId) {
                respond(['error' => 'Du darfst nur eigene Zielzeiten bearbeiten.'], 403);
            }

            $stmt = $pdo->prepare('
                UPDATE target_times
                SET athlete_id = ?, period = ?, t60 = ?, t100 = ?, t200 = ?, t400 = ?, recorded_at = ?
                WHERE id = ?
            ');
            $stmt->execute([$athleteId, $period, $t60, $t100, $t200, $t400, $recordedAt, $id]);
        } else {
            $stmt = $pdo->prepare('
                INSERT INTO target_times (athlete_id, period, t60, t100, t200, t400, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ');
            $stmt->execute([$athleteId, $period, $t60, $t100, $t200, $t400, $recordedAt]);
            $id = (int)$pdo->lastInsertId();
        }

        $fetchStmt = $pdo->prepare('SELECT id, athlete_id, period, t60, t100, t200, t400, recorded_at, created_at FROM target_times WHERE id = ? LIMIT 1');
        $fetchStmt->execute([$id]);
        respond(['target_time' => formatTargetTimeRow($fetchStmt->fetch())]);
    }

    // 5. Delete a target time entry (admin & coach: any; athlete: own linked athlete only)
    if ($method === 'DELETE' && $action === 'delete_target_time') {
        $id = parsePositiveInt($_GET['id'] ?? null);
        if ($id === null) {
            respond(['error' => 'Ungültige Zielzeiten-ID.'], 400);
        }

        $checkStmt = $pdo->prepare('
            SELECT tt.id, a.user_id AS owner_user_id
            FROM target_times tt
            INNER JOIN athletes a ON a.id = tt.athlete_id
            WHERE tt.id = ?
            LIMIT 1
        ');
        $checkStmt->execute([$id]);
        $existingTarget = $checkStmt->fetch();
        if (!$existingTarget) {
            respond(['error' => 'Zielzeit-Eintrag nicht gefunden.'], 404);
        }

        if (!$isCoachOrAdmin && (int)($existingTarget['owner_user_id'] ?? 0) !== $currentUserId) {
            respond(['error' => 'Du darfst nur eigene Zielzeiten löschen.'], 403);
        }

        $stmt = $pdo->prepare('DELETE FROM target_times WHERE id = ?');
        $stmt->execute([$id]);

        respond(['deleted' => $id]);
    }

    respond(['error' => 'Unbekannte API-Aktion.'], 400);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    respond(['error' => 'Interner Serverfehler bei der Verarbeitung der Anfrage.'], 500);
}
