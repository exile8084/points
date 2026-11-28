<?php
/**
 * 포인트 적립 앱 API (Synology Web Station + PHP 7.4 이상 + PDO_SQLite)
 *
 * URL 재작성 없이 동작하도록 모든 요청은 index.php?action=... 형태입니다.
 * 로컬 개발용 dev-server.mjs 가 동일한 명세를 구현하므로, 한쪽을 고치면 다른 쪽도 맞춰 주세요.
 *
 * 32비트 PHP(DS214play)를 고려해 시각은 ISO 8601 문자열로 저장하고,
 * PHP 8.1 미만의 PDO_SQLite 는 숫자를 문자열로 돌려주므로 항상 (int) 변환합니다.
 */

declare(strict_types=1);

const DEFAULT_GOAL = 100;
const GOAL_MIN = 1;
const GOAL_MAX = 100000;
const COOKIE_NAME = 'points_token';
const TOKEN_TTL = 10368000; // 120일
const DEFAULT_MEMBER_PASSWORD = '1234';
const DEFAULT_ADMIN_PASSWORD = 'admin1234';
const PASSWORD_MIN = 4;
const PASSWORD_MAX_BYTES = 72; // bcrypt 한계
const TITLE_MAX = 40;
const DEFAULT_APP_TITLE = '포인트 적립';
const APP_TITLE_MAX = 30;
const DELTA_MAX = 1000;
const DATA_DIR = __DIR__ . '/data';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

class ApiError extends Exception
{
    /** @var int */
    public $status;

    public function __construct(int $status, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function respond(array $body, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function now_iso(): string
{
    return gmdate('Y-m-d\TH:i:s\Z');
}

// ---------------------------------------------------------------------------
// 데이터베이스
// ---------------------------------------------------------------------------

/** data 폴더와 직접 접근 차단 파일을 준비합니다. */
function ensure_data_dir(): void
{
    if (!is_dir(DATA_DIR) && !@mkdir(DATA_DIR, 0770, true) && !is_dir(DATA_DIR)) {
        throw new ApiError(500, 'data 폴더를 만들 수 없습니다. api 폴더에 http 그룹 쓰기 권한을 주세요.');
    }
    if (!is_writable(DATA_DIR)) {
        throw new ApiError(500, 'data 폴더에 쓸 수 없습니다. http 그룹 쓰기 권한을 확인하세요.');
    }
    $htaccess = DATA_DIR . '/.htaccess';
    if (!is_file($htaccess)) {
        @file_put_contents($htaccess, "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order deny,allow\n  Deny from all\n</IfModule>\n");
    }
    $index = DATA_DIR . '/index.php';
    if (!is_file($index)) {
        @file_put_contents($index, "<?php\nhttp_response_code(403);\nexit('Forbidden');\n");
    }
}

/**
 * 쓰기 트랜잭션. BEGIN IMMEDIATE 로 시작부터 쓰기 잠금을 잡아
 * 동시 요청이 같은 점수를 읽고 덮어쓰는 일을 막습니다.
 *
 * @return mixed
 */
function transaction(PDO $db, callable $work)
{
    $db->exec('BEGIN IMMEDIATE');
    try {
        $result = $work();
        $db->exec('COMMIT');
        return $result;
    } catch (Throwable $e) {
        try {
            $db->exec('ROLLBACK');
        } catch (Throwable $ignored) {
            // 이미 롤백된 경우
        }
        throw $e;
    }
}

function run(PDO $db, string $sql, array $params = []): PDOStatement
{
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}

/** @return array|null */
function fetch_one(PDO $db, string $sql, array $params = [])
{
    $stmt = run($db, $sql, $params);
    $row = $stmt->fetch();
    $stmt->closeCursor();
    return $row === false ? null : $row;
}

function open_database(): PDO
{
    if (!extension_loaded('pdo_sqlite')) {
        throw new ApiError(500, 'PHP의 pdo_sqlite 확장이 꺼져 있습니다. Web Station PHP 프로필에서 활성화하세요.');
    }
    ensure_data_dir();

    $db = new PDO('sqlite:' . __DIR__ . '/data/points.db');
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $db->setAttribute(PDO::ATTR_TIMEOUT, 5); // 잠금 대기(초)

    $version = (int) fetch_one($db, 'PRAGMA user_version')['user_version'];
    if ($version < 1) {
        initialize_database($db);
    }
    migrate_database($db);
    return $db;
}

function has_column(PDO $db, string $table, string $column): bool
{
    // $table 은 코드에 적힌 고정 이름만 전달합니다.
    $columns = run($db, 'PRAGMA table_info(' . $table . ')')->fetchAll();
    return in_array($column, array_column($columns, 'name'), true);
}

/** 이전 버전에서 만든 DB 에 없는 컬럼을 추가합니다. 기존 데이터는 유지됩니다. */
function migrate_database(PDO $db): void
{
    $columns = [
        ['logs', 'undone_at', 'TEXT NULL'],
        ['seasons', 'goal', 'INTEGER NOT NULL DEFAULT ' . DEFAULT_GOAL],
    ];
    $missing = array_filter($columns, function (array $item) use ($db) {
        return !has_column($db, $item[0], $item[1]);
    });
    if (!$missing) {
        return;
    }
    transaction($db, function () use ($db, $missing) {
        foreach ($missing as list($table, $column, $definition)) {
            // 쓰기 잠금을 기다리는 사이 다른 요청이 추가했을 수 있어 다시 확인합니다.
            if (!has_column($db, $table, $column)) {
                $db->exec("ALTER TABLE $table ADD COLUMN $column $definition");
            }
        }
        run($db, "INSERT OR IGNORE INTO settings (key, value) VALUES ('goal_points', ?)", [(string) DEFAULT_GOAL]);
    });
}

function initialize_database(PDO $db): void
{
    transaction($db, function () use ($db) {
        $db->exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS seasons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            number INTEGER NOT NULL UNIQUE,
            start_points INTEGER NOT NULL,
            current_points INTEGER NOT NULL,
            started_at TEXT NOT NULL,
            ended_at TEXT
        )');
        $db->exec('CREATE TABLE IF NOT EXISTS rules (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            delta INTEGER NOT NULL
        )');
        $db->exec('CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            season_id INTEGER NOT NULL REFERENCES seasons(id),
            type TEXT NOT NULL,
            title TEXT NOT NULL,
            delta INTEGER NOT NULL,
            total INTEGER NOT NULL,
            created_at TEXT NOT NULL
        )');
        $db->exec('CREATE INDEX IF NOT EXISTS idx_logs_season ON logs(season_id, id)');

        if ((int) fetch_one($db, 'SELECT COUNT(*) AS c FROM settings')['c'] === 0) {
            $defaults = [
                'member_hash' => password_hash(DEFAULT_MEMBER_PASSWORD, PASSWORD_DEFAULT),
                'admin_hash' => password_hash(DEFAULT_ADMIN_PASSWORD, PASSWORD_DEFAULT),
                'member_ver' => '1',
                'admin_ver' => '1',
                'member_default' => '1',
                'admin_default' => '1',
                'revision' => '1',
                'app_title' => DEFAULT_APP_TITLE,
                'goal_points' => (string) DEFAULT_GOAL,
            ];
            foreach ($defaults as $key => $value) {
                run($db, 'INSERT INTO settings (key, value) VALUES (?, ?)', [$key, $value]);
            }
        }
        if ((int) fetch_one($db, 'SELECT COUNT(*) AS c FROM rules')['c'] === 0) {
            $samples = [['청소', 5], ['정리정돈', 3], ['지각', -3], ['규칙 위반', -5]];
            foreach ($samples as $rule) {
                run($db, 'INSERT INTO rules (title, delta) VALUES (?, ?)', $rule);
            }
        }
        if ((int) fetch_one($db, 'SELECT COUNT(*) AS c FROM seasons')['c'] === 0) {
            run($db, 'INSERT INTO seasons (number, start_points, current_points, started_at) VALUES (1, 0, 0, ?)', [now_iso()]);
        }
        $db->exec('PRAGMA user_version = 1');
    });
}

function get_setting(PDO $db, string $key): string
{
    $row = fetch_one($db, 'SELECT value FROM settings WHERE key = ?', [$key]);
    return $row === null ? '' : (string) $row['value'];
}

function set_setting(PDO $db, string $key, string $value): void
{
    run($db, 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [$key, $value]);
}

/** app_title 이 없는 기존 DB 는 기본 제목을 씁니다. */
function get_app_title(PDO $db): string
{
    $title = get_setting($db, 'app_title');
    return $title === '' ? DEFAULT_APP_TITLE : $title;
}

/** 새 회차에 적용할 목표 점수 */
function get_goal_points(PDO $db): int
{
    $goal = (int) get_setting($db, 'goal_points');
    return $goal >= GOAL_MIN && $goal <= GOAL_MAX ? $goal : DEFAULT_GOAL;
}

/** 화면 갱신 판단용 변경 번호 */
function bump_revision(PDO $db): void
{
    set_setting($db, 'revision', (string) ((int) get_setting($db, 'revision') + 1));
}

// ---------------------------------------------------------------------------
// 인증 (HMAC-SHA256 서명 HttpOnly 쿠키)
// ---------------------------------------------------------------------------

/**
 * 서명 키는 DB 가 아니라 secret.php 에 둡니다. .htaccess 가 무시되는 서버에서
 * DB 파일이 노출되더라도 .php 는 실행만 되므로 키가 새지 않아 토큰 위조를 막습니다.
 */
function load_secret(PDO $db): string
{
    $path = DATA_DIR . '/secret.php';
    $read = function () use ($path) {
        $content = is_file($path) ? (string) file_get_contents($path) : '';
        return preg_match("/'([a-f0-9]{64})'/", $content, $m) ? $m[1] : null;
    };

    $secret = $read();
    if ($secret !== null) {
        return $secret;
    }
    return transaction($db, function () use ($path, $read) {
        $existing = $read();
        if ($existing !== null) {
            return $existing;
        }
        $created = bin2hex(random_bytes(32));
        $tmp = $path . '.' . bin2hex(random_bytes(4)) . '.php';
        if (file_put_contents($tmp, "<?php\n// 자동 생성된 서명 키. 공유하지 마세요.\nreturn '" . $created . "';\n") === false
            || !rename($tmp, $path)) {
            throw new ApiError(500, '서명 키를 저장할 수 없습니다. data 폴더 권한을 확인하세요.');
        }
        return $created;
    });
}

function base64url_encode(string $data): string
{
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function base64url_decode(string $data): string
{
    return (string) base64_decode(strtr($data, '-_', '+/'));
}

function sign(string $payload, string $secret): string
{
    return base64url_encode(hash_hmac('sha256', $payload, $secret, true));
}

function create_token(PDO $db, string $role): string
{
    $payload = base64url_encode((string) json_encode([
        'role' => $role,
        'ver' => (int) get_setting($db, $role . '_ver'),
        'exp' => time() + TOKEN_TTL,
    ]));
    return $payload . '.' . sign($payload, load_secret($db));
}

/** @return string|null 유효한 토큰이면 역할 */
function current_role(PDO $db)
{
    $token = $_COOKIE[COOKIE_NAME] ?? '';
    if (!is_string($token) || substr_count($token, '.') !== 1) {
        return null;
    }
    list($payload, $signature) = explode('.', $token);
    if (!hash_equals(sign($payload, load_secret($db)), $signature)) {
        return null;
    }
    $data = json_decode(base64url_decode($payload), true);
    if (!is_array($data) || !isset($data['role'], $data['ver'], $data['exp'])) {
        return null;
    }
    $role = $data['role'];
    if (($role !== 'member' && $role !== 'admin') || $data['exp'] < time()) {
        return null;
    }
    // 비밀번호가 바뀌면 버전이 올라가 기존 로그인이 모두 해제됩니다.
    if ((int) get_setting($db, $role . '_ver') !== (int) $data['ver']) {
        return null;
    }
    return $role;
}

function set_token_cookie(string $value, int $expires): void
{
    $script = str_replace('\\', '/', (string) ($_SERVER['SCRIPT_NAME'] ?? ''));
    $slash = strrpos($script, '/');
    $path = $slash === false ? '/' : substr($script, 0, $slash + 1);
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    setcookie(COOKIE_NAME, $value, [
        'expires' => $expires,
        'path' => $path,
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

function require_login(PDO $db): string
{
    $role = current_role($db);
    if ($role === null) {
        throw new ApiError(401, '로그인이 필요합니다.');
    }
    return $role;
}

function require_admin(PDO $db): void
{
    if (require_login($db) !== 'admin') {
        throw new ApiError(403, '관리자만 할 수 있는 작업입니다.');
    }
}

// ---------------------------------------------------------------------------
// 입력 검증
// ---------------------------------------------------------------------------

function read_body(): array
{
    // JSON 만 받습니다. 다른 사이트의 폼 전송(CSRF)을 차단하는 역할도 합니다.
    $type = (string) ($_SERVER['CONTENT_TYPE'] ?? $_SERVER['HTTP_CONTENT_TYPE'] ?? '');
    if (stripos($type, 'application/json') !== 0) {
        throw new ApiError(415, 'Content-Type 은 application/json 이어야 합니다.');
    }
    $raw = (string) file_get_contents('php://input', false, null, 0, 10001);
    if (strlen($raw) > 10000) {
        throw new ApiError(400, '요청이 너무 큽니다.');
    }
    $data = json_decode($raw === '' ? '{}' : $raw, true);
    if (!is_array($data)) {
        throw new ApiError(400, '잘못된 JSON 요청입니다.');
    }
    return $data;
}

/** @param mixed $value */
function to_integer($value, int $min, int $max, string $message): int
{
    $isInteger = is_int($value) || (is_float($value) && floor($value) === $value);
    if (!$isInteger || $value < $min || $value > $max) {
        throw new ApiError(400, $message);
    }
    return (int) $value;
}

/** @param mixed $value */
function to_id($value): int
{
    return to_integer($value, 1, 2147483647, '잘못된 ID 입니다.');
}

/**
 * 앞뒤 공백을 제거하고 글자 수를 확인합니다.
 *
 * @param mixed $value
 */
function parse_text($value, int $max, string $message): string
{
    $text = is_string($value) ? (string) preg_replace('/^\s+|\s+$/u', '', $value) : '';
    $length = (int) preg_match_all('/./us', $text);
    if ($length < 1 || $length > $max) {
        throw new ApiError(400, $message);
    }
    return $text;
}

function parse_rule(array $body): array
{
    $title = parse_text($body['title'] ?? null, TITLE_MAX, '규칙 이름은 1~' . TITLE_MAX . '자로 입력하세요.');
    $message = '점수는 -' . DELTA_MAX . '~' . DELTA_MAX . ' 사이의 0이 아닌 정수여야 합니다.';
    $delta = to_integer($body['delta'] ?? null, -DELTA_MAX, DELTA_MAX, $message);
    if ($delta === 0) {
        throw new ApiError(400, $message);
    }
    return [$title, $delta];
}

// ---------------------------------------------------------------------------
// 조회
// ---------------------------------------------------------------------------

function season_dto(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'number' => (int) $row['number'],
        'startPoints' => (int) $row['start_points'],
        'currentPoints' => (int) $row['current_points'],
        'goal' => (int) $row['goal'],
        'startedAt' => $row['started_at'],
        'endedAt' => $row['ended_at'],
        'logCount' => (int) $row['log_count'],
    ];
}

function log_dto(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'seasonId' => (int) $row['season_id'],
        'seasonNumber' => (int) $row['season_number'],
        'type' => $row['type'],
        'title' => $row['title'],
        'delta' => (int) $row['delta'],
        'total' => (int) $row['total'],
        'createdAt' => $row['created_at'],
        'undoneAt' => $row['undone_at'],
    ];
}

function active_season(PDO $db): array
{
    $row = fetch_one($db, 'SELECT * FROM seasons WHERE ended_at IS NULL ORDER BY number DESC LIMIT 1');
    if ($row === null) {
        throw new ApiError(500, '진행 중인 회차가 없습니다.');
    }
    return $row;
}

function query_logs(PDO $db, $seasonId, $before, int $limit, bool $includeUndone = false): array
{
    $where = [];
    $params = [];
    if (!$includeUndone) {
        $where[] = 'l.undone_at IS NULL';
    }
    if ($seasonId !== null) {
        $where[] = 'l.season_id = ?';
        $params[] = $seasonId;
    }
    if ($before !== null) {
        $where[] = 'l.id < ?';
        $params[] = $before;
    }
    $sql = 'SELECT l.*, s.number AS season_number FROM logs l JOIN seasons s ON s.id = l.season_id'
        . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
        . ' ORDER BY l.id DESC LIMIT ' . $limit; // $limit 은 검증된 정수
    return array_map('log_dto', run($db, $sql, $params)->fetchAll());
}

function build_status(PDO $db, string $role): array
{
    // 읽기 트랜잭션으로 묶어 서로 다른 시점의 값이 섞이지 않게 합니다.
    $db->exec('BEGIN');
    try {
        $seasons = array_map('season_dto', run($db, "SELECT s.*,
                (SELECT COUNT(*) FROM logs l
                    WHERE l.season_id = s.id AND l.type = 'rule' AND l.undone_at IS NULL) AS log_count
            FROM seasons s ORDER BY s.number DESC")->fetchAll());
        $active = null;
        foreach ($seasons as $season) {
            if ($season['endedAt'] === null) {
                $active = $season;
                break;
            }
        }
        if ($active === null) {
            throw new ApiError(500, '진행 중인 회차가 없습니다.');
        }
        $rules = array_map(function (array $row) {
            return ['id' => (int) $row['id'], 'title' => $row['title'], 'delta' => (int) $row['delta']];
        }, run($db, 'SELECT * FROM rules ORDER BY id')->fetchAll());
        $recent = query_logs($db, $active['id'], null, 5);

        $status = [
            'appTitle' => get_app_title($db),
            'role' => $role,
            'goal' => $active['goal'],
            'revision' => (int) get_setting($db, 'revision'),
            'season' => $active,
            'seasons' => $seasons,
            'rules' => $rules,
            'recentLogs' => $recent,
            // 되돌리기는 진행 중인 회차의 되돌리지 않은 마지막 기록이 규칙 적용일 때만 가능
            'undoableLog' => ($recent && $recent[0]['type'] === 'rule') ? $recent[0] : null,
        ];
        if ($role === 'admin') {
            $status['defaultPasswords'] = [
                'member' => get_setting($db, 'member_default') === '1',
                'admin' => get_setting($db, 'admin_default') === '1',
            ];
        }
        $db->exec('COMMIT');
        return $status;
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
}

// ---------------------------------------------------------------------------
// 액션
// ---------------------------------------------------------------------------

function action_login(PDO $db, array $body): void
{
    $password = $body['password'] ?? null;
    $role = null;
    if (is_string($password) && $password !== '' && strlen($password) <= PASSWORD_MAX_BYTES
        && strpos($password, "\0") === false) {
        if (password_verify($password, get_setting($db, 'admin_hash'))) {
            $role = 'admin';
        } elseif (password_verify($password, get_setting($db, 'member_hash'))) {
            $role = 'member';
        }
    }
    if ($role === null) {
        usleep(600000); // 무차별 대입 속도 완화
        throw new ApiError(401, '비밀번호가 올바르지 않습니다.');
    }
    set_token_cookie(create_token($db, $role), time() + TOKEN_TTL);
    respond(['role' => $role]);
}

function action_apply(PDO $db, array $body): void
{
    $ruleId = to_id($body['ruleId'] ?? null);
    transaction($db, function () use ($db, $ruleId) {
        $rule = fetch_one($db, 'SELECT * FROM rules WHERE id = ?', [$ruleId]);
        if ($rule === null) {
            throw new ApiError(404, '삭제되었거나 없는 규칙입니다.');
        }
        $season = active_season($db);
        $delta = (int) $rule['delta'];
        $total = (int) $season['current_points'] + $delta;
        run($db, 'UPDATE seasons SET current_points = ? WHERE id = ?', [$total, (int) $season['id']]);
        run($db, "INSERT INTO logs (season_id, type, title, delta, total, created_at) VALUES (?, 'rule', ?, ?, ?, ?)",
            [(int) $season['id'], $rule['title'], $delta, $total, now_iso()]);
        bump_revision($db);
    });
}

function action_undo(PDO $db, array $body): void
{
    $logId = to_id($body['logId'] ?? null);
    transaction($db, function () use ($db, $logId) {
        $season = active_season($db);
        $last = fetch_one($db, 'SELECT * FROM logs WHERE season_id = ? AND undone_at IS NULL ORDER BY id DESC LIMIT 1',
            [(int) $season['id']]);
        if ($last === null || $last['type'] !== 'rule') {
            throw new ApiError(409, '이번 회차에 되돌릴 기록이 없습니다.');
        }
        // 화면에서 본 기록과 다르면 거절해 중복 취소를 막습니다.
        if ((int) $last['id'] !== $logId) {
            throw new ApiError(409, '그 사이 기록이 변경되었습니다. 확인 후 다시 시도하세요.');
        }
        run($db, 'UPDATE seasons SET current_points = ? WHERE id = ?',
            [(int) $season['current_points'] - (int) $last['delta'], (int) $season['id']]);
        // 기록은 지우지 않고 되돌린 시각만 남깁니다.
        run($db, 'UPDATE logs SET undone_at = ? WHERE id = ?', [now_iso(), $logId]);
        bump_revision($db);
    });
}

function action_next_season(PDO $db, array $body): void
{
    $seasonId = to_id($body['seasonId'] ?? null);
    transaction($db, function () use ($db, $seasonId) {
        $season = active_season($db);
        if ((int) $season['id'] !== $seasonId) {
            throw new ApiError(409, '이미 다음 회차가 시작되었습니다.');
        }
        $current = (int) $season['current_points'];
        $goal = (int) $season['goal'];
        if ($current < $goal) {
            throw new ApiError(409, '목표 ' . $goal . '점을 달성해야 다음 회차를 시작할 수 있습니다.');
        }
        $carry = max(0, $current - $goal);
        $number = (int) $season['number'];
        $now = now_iso();
        run($db, 'UPDATE seasons SET ended_at = ? WHERE id = ?', [$now, $seasonId]);
        run($db, 'INSERT INTO seasons (number, start_points, current_points, goal, started_at) VALUES (?, ?, ?, ?, ?)',
            [$number + 1, $carry, $carry, get_goal_points($db), $now]);
        $newId = (int) $db->lastInsertId();
        run($db, "INSERT INTO logs (season_id, type, title, delta, total, created_at) VALUES (?, 'carryover', ?, ?, ?, ?)",
            [$newId, $number . '회차 이월 포인트', $carry, $carry, $now]);
        bump_revision($db);
    });
}

/** 진행 중인 회차의 점수와 기록만 지웁니다. 마감한 회차는 건드리지 않습니다. */
function action_reset_season(PDO $db, array $body): void
{
    $seasonId = to_id($body['seasonId'] ?? null);
    transaction($db, function () use ($db, $seasonId) {
        $season = active_season($db);
        if ((int) $season['id'] !== $seasonId) {
            throw new ApiError(409, '그 사이 회차가 변경되었습니다. 확인 후 다시 시도하세요.');
        }
        run($db, 'DELETE FROM logs WHERE season_id = ?', [$seasonId]);
        run($db, 'UPDATE seasons SET start_points = 0, current_points = 0 WHERE id = ?', [$seasonId]);
        bump_revision($db);
    });
}

function action_update_title(PDO $db, array $body): void
{
    $title = parse_text($body['title'] ?? null, APP_TITLE_MAX, '제목은 1~' . APP_TITLE_MAX . '자로 입력하세요.');
    transaction($db, function () use ($db, $title) {
        set_setting($db, 'app_title', $title);
        bump_revision($db);
    });
}

/** 목표 점수는 진행 중인 회차부터 적용합니다. 마감한 회차의 목표는 바꾸지 않습니다. */
function action_update_goal(PDO $db, array $body): void
{
    $goal = to_integer($body['goal'] ?? null, GOAL_MIN, GOAL_MAX,
        '목표 점수는 ' . GOAL_MIN . '~' . GOAL_MAX . ' 사이의 정수여야 합니다.');
    transaction($db, function () use ($db, $goal) {
        $season = active_season($db);
        set_setting($db, 'goal_points', (string) $goal);
        run($db, 'UPDATE seasons SET goal = ? WHERE id = ?', [$goal, (int) $season['id']]);
        bump_revision($db);
    });
}

function action_rule_save(PDO $db, array $body, bool $isUpdate): void
{
    $id = $isUpdate ? to_id($body['id'] ?? null) : 0;
    list($title, $delta) = parse_rule($body);
    transaction($db, function () use ($db, $isUpdate, $id, $title, $delta) {
        if (!$isUpdate) {
            run($db, 'INSERT INTO rules (title, delta) VALUES (?, ?)', [$title, $delta]);
        } elseif (run($db, 'UPDATE rules SET title = ?, delta = ? WHERE id = ?', [$title, $delta, $id])->rowCount() === 0) {
            throw new ApiError(404, '삭제되었거나 없는 규칙입니다.');
        }
        bump_revision($db);
    });
}

function action_rule_delete(PDO $db, array $body): void
{
    $id = to_id($body['id'] ?? null);
    transaction($db, function () use ($db, $id) {
        if (run($db, 'DELETE FROM rules WHERE id = ?', [$id])->rowCount() === 0) {
            throw new ApiError(404, '삭제되었거나 없는 규칙입니다.');
        }
        bump_revision($db);
    });
}

function action_change_password(PDO $db, array $body): void
{
    $target = $body['target'] ?? null;
    if ($target !== 'member' && $target !== 'admin') {
        throw new ApiError(400, '변경 대상이 올바르지 않습니다.');
    }
    $current = $body['currentPassword'] ?? null;
    $new = $body['newPassword'] ?? null;
    if (!is_string($current) || strpos($current, "\0") !== false
        || !password_verify($current, get_setting($db, 'admin_hash'))) {
        usleep(600000);
        // 401 은 로그인 만료로 처리되므로 400 을 씁니다.
        throw new ApiError(400, '현재 관리자 비밀번호가 올바르지 않습니다.');
    }
    if (!is_string($new) || (int) preg_match_all('/./us', $new) < PASSWORD_MIN
        || strlen($new) > PASSWORD_MAX_BYTES || strpos($new, "\0") !== false) {
        throw new ApiError(400, '새 비밀번호는 ' . PASSWORD_MIN . '자 이상, ' . PASSWORD_MAX_BYTES . '바이트 이하여야 합니다.');
    }
    $other = $target === 'admin' ? 'member' : 'admin';
    if (password_verify($new, get_setting($db, $other . '_hash'))) {
        throw new ApiError(400, '멤버와 관리자 비밀번호는 서로 달라야 합니다.');
    }
    $hash = password_hash($new, PASSWORD_DEFAULT);
    $isDefault = $new === ($target === 'admin' ? DEFAULT_ADMIN_PASSWORD : DEFAULT_MEMBER_PASSWORD);
    transaction($db, function () use ($db, $target, $hash, $isDefault) {
        set_setting($db, $target . '_hash', $hash);
        set_setting($db, $target . '_ver', (string) ((int) get_setting($db, $target . '_ver') + 1));
        set_setting($db, $target . '_default', $isDefault ? '1' : '0');
        bump_revision($db);
    });
    if ($target === 'admin') {
        // 변경한 본인은 로그인 상태를 유지합니다.
        set_token_cookie(create_token($db, 'admin'), time() + TOKEN_TTL);
    }
}

// ---------------------------------------------------------------------------
// 라우팅
// ---------------------------------------------------------------------------

function handle_request(): void
{
    $action = isset($_GET['action']) && is_string($_GET['action']) ? $_GET['action'] : '';
    $methods = [
        'meta' => 'GET',
        'status' => 'GET',
        'logs' => 'GET',
        'login' => 'POST',
        'logout' => 'POST',
        'apply' => 'POST',
        'undo' => 'POST',
        'next_season' => 'POST',
        'reset_season' => 'POST',
        'update_title' => 'POST',
        'update_goal' => 'POST',
        'rule_create' => 'POST',
        'rule_update' => 'POST',
        'rule_delete' => 'POST',
        'change_password' => 'POST',
    ];
    if (!isset($methods[$action])) {
        throw new ApiError(404, '알 수 없는 요청입니다.');
    }
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method !== $methods[$action]) {
        header('Allow: ' . $methods[$action]);
        throw new ApiError(405, '허용되지 않는 요청 방식입니다.');
    }
    $body = $method === 'POST' ? read_body() : [];
    $db = open_database();

    switch ($action) {
        case 'meta':
            // 로그인 화면에도 제목이 필요해 인증 없이 제공합니다.
            respond(['appTitle' => get_app_title($db)]);
            return;
        case 'login':
            action_login($db, $body);
            return;
        case 'logout':
            set_token_cookie('', 1);
            respond(['ok' => true]);
            return;
        case 'status':
            respond(build_status($db, require_login($db)));
            return;
        case 'logs':
            $role = require_login($db);
            $query = function (string $key, int $min, int $max) {
                if (!isset($_GET[$key]) || $_GET[$key] === '') {
                    return null;
                }
                $value = $_GET[$key];
                if (!is_string($value) || !preg_match('/^\d{1,10}$/', $value)) {
                    throw new ApiError(400, '잘못된 조회 조건입니다.');
                }
                return to_integer((float) $value, $min, $max, '잘못된 조회 조건입니다.');
            };
            $limit = $query('limit', 1, 200) ?? 50;
            $includeUndone = $query('includeUndone', 0, 1) === 1;
            if ($includeUndone && $role !== 'admin') {
                throw new ApiError(403, '되돌린 기록은 관리자만 볼 수 있습니다.');
            }
            // 한 건 더 읽어 다음 페이지가 있는지 확인합니다.
            $logs = query_logs($db, $query('season', 1, 2147483647), $query('before', 1, 2147483647), $limit + 1,
                $includeUndone);
            respond(['logs' => array_slice($logs, 0, $limit), 'hasMore' => count($logs) > $limit]);
            return;
    }

    require_admin($db);
    switch ($action) {
        case 'apply':
            action_apply($db, $body);
            break;
        case 'undo':
            action_undo($db, $body);
            break;
        case 'next_season':
            action_next_season($db, $body);
            break;
        case 'reset_season':
            action_reset_season($db, $body);
            break;
        case 'update_title':
            action_update_title($db, $body);
            break;
        case 'update_goal':
            action_update_goal($db, $body);
            break;
        case 'rule_create':
            action_rule_save($db, $body, false);
            break;
        case 'rule_update':
            action_rule_save($db, $body, true);
            break;
        case 'rule_delete':
            action_rule_delete($db, $body);
            break;
        case 'change_password':
            action_change_password($db, $body);
            break;
    }
    // 모든 변경 작업은 최신 상태를 돌려줍니다.
    respond(build_status($db, 'admin'));
}

try {
    handle_request();
} catch (ApiError $e) {
    respond(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('[points] ' . $e);
    respond(['error' => '서버 오류가 발생했습니다. PHP 오류 로그를 확인하세요.'], 500);
}
