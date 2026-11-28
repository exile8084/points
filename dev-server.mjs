/**
 * 로컬 개발용 API 서버 (PHP 없이 Node.js 내장 모듈만 사용)
 * public/api/index.php 와 동일한 /api/index.php?action=... 명세를 구현합니다.
 * 한쪽을 고치면 다른 쪽도 맞춰 주세요.
 *
 * 환경 변수: POINTS_API_PORT (기본 3001), POINTS_DATA_DIR (기본 ./.dev-data)
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const DEFAULT_GOAL = 100;
const GOAL_MIN = 1;
const GOAL_MAX = 100000;
const COOKIE_NAME = 'points_token';
const TOKEN_TTL = 10368000; // 120일
const DEFAULT_PASSWORDS = { member: '1234', admin: 'admin1234' };
const PASSWORD_MIN = 4;
const PASSWORD_MAX_BYTES = 72;
const TITLE_MAX = 40;
const DEFAULT_APP_TITLE = '포인트 적립';
const APP_TITLE_MAX = 30;
const DELTA_MAX = 1000;
const MAX_ID = 2147483647;

const PORT = Number(process.env.POINTS_API_PORT) || 3001;
const root = fileURLToPath(new URL('.', import.meta.url));
// public/ 안에 DB 를 만들면 빌드 결과물에 섞이므로 별도 폴더를 사용합니다.
const dataDir = resolve(root, process.env.POINTS_DATA_DIR || '.dev-data');

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// ---------------------------------------------------------------------------
// 비밀번호
// ---------------------------------------------------------------------------

function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(password, salt, 32).toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}

// ---------------------------------------------------------------------------
// 데이터베이스
// ---------------------------------------------------------------------------

mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'points.db'));
db.exec('PRAGMA busy_timeout = 5000');

const run = (sql, ...params) => db.prepare(sql).run(...params);
const fetchOne = (sql, ...params) => db.prepare(sql).get(...params) ?? null;
const fetchAll = (sql, ...params) => db.prepare(sql).all(...params);

function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const getSetting = (key) => fetchOne('SELECT value FROM settings WHERE key = ?', key)?.value ?? '';
const setSetting = (key, value) => run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, String(value));
const bumpRevision = () => setSetting('revision', Number(getSetting('revision')) + 1);
// app_title 이 없는 기존 DB 는 기본 제목을 씁니다.
const getAppTitle = () => getSetting('app_title') || DEFAULT_APP_TITLE;
// 새 회차에 적용할 목표 점수
const getGoalPoints = () => {
  const goal = Number(getSetting('goal_points'));
  return Number.isInteger(goal) && goal >= GOAL_MIN && goal <= GOAL_MAX ? goal : DEFAULT_GOAL;
};

function initializeDatabase() {
  if (fetchOne('PRAGMA user_version').user_version >= 1) return;
  transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS seasons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        number INTEGER NOT NULL UNIQUE,
        start_points INTEGER NOT NULL,
        current_points INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT
      );
      CREATE TABLE IF NOT EXISTS rules (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        delta INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        season_id INTEGER NOT NULL REFERENCES seasons(id),
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        delta INTEGER NOT NULL,
        total INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_logs_season ON logs(season_id, id);
    `);

    if (fetchOne('SELECT COUNT(*) AS c FROM settings').c === 0) {
      const defaults = {
        member_hash: hashPassword(DEFAULT_PASSWORDS.member),
        admin_hash: hashPassword(DEFAULT_PASSWORDS.admin),
        member_ver: 1,
        admin_ver: 1,
        member_default: 1,
        admin_default: 1,
        revision: 1,
        app_title: DEFAULT_APP_TITLE,
        goal_points: DEFAULT_GOAL,
        // PHP 는 secret.php 에 저장합니다. 개발 DB 는 웹에 노출되지 않으므로 여기에 둡니다.
        secret: randomBytes(32).toString('hex'),
      };
      for (const [key, value] of Object.entries(defaults)) setSetting(key, value);
    }
    if (fetchOne('SELECT COUNT(*) AS c FROM rules').c === 0) {
      for (const [title, delta] of [['청소', 5], ['정리정돈', 3], ['지각', -3], ['규칙 위반', -5]]) {
        run('INSERT INTO rules (title, delta) VALUES (?, ?)', title, delta);
      }
    }
    if (fetchOne('SELECT COUNT(*) AS c FROM seasons').c === 0) {
      run('INSERT INTO seasons (number, start_points, current_points, started_at) VALUES (1, 0, 0, ?)', nowIso());
    }
    db.exec('PRAGMA user_version = 1');
  });
}

const hasColumn = (table, column) => fetchAll(`PRAGMA table_info(${table})`).some((row) => row.name === column);

/** 이전 버전에서 만든 DB 에 없는 컬럼을 추가합니다. 기존 데이터는 유지됩니다. */
function migrateDatabase() {
  const missing = [
    ['logs', 'undone_at', 'TEXT NULL'],
    ['seasons', 'goal', `INTEGER NOT NULL DEFAULT ${DEFAULT_GOAL}`],
  ].filter(([table, column]) => !hasColumn(table, column));
  if (missing.length === 0) return;
  transaction(() => {
    for (const [table, column, definition] of missing) {
      // 쓰기 잠금을 기다리는 사이 다른 프로세스가 추가했을 수 있어 다시 확인합니다.
      if (!hasColumn(table, column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    run("INSERT OR IGNORE INTO settings (key, value) VALUES ('goal_points', ?)", String(DEFAULT_GOAL));
  });
}

initializeDatabase();
migrateDatabase();

// ---------------------------------------------------------------------------
// 인증 (HMAC-SHA256 서명 HttpOnly 쿠키)
// ---------------------------------------------------------------------------

const sign = (payload) => createHmac('sha256', getSetting('secret')).update(payload).digest('base64url');

function createToken(role) {
  const payload = Buffer.from(
    JSON.stringify({ role, ver: Number(getSetting(`${role}_ver`)), exp: Math.floor(Date.now() / 1000) + TOKEN_TTL }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function currentRole(req) {
  const cookie = (req.headers.cookie ?? '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  const parts = cookie?.slice(COOKIE_NAME.length + 1).split('.') ?? [];
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if ((data.role !== 'member' && data.role !== 'admin') || data.exp < Date.now() / 1000) return null;
  if (Number(getSetting(`${data.role}_ver`)) !== data.ver) return null;
  return data.role;
}

function setTokenCookie(res, value, maxAge) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${value}; Max-Age=${maxAge}; Path=/api/; HttpOnly; SameSite=Strict`);
}

function requireLogin(req) {
  const role = currentRole(req);
  if (!role) throw new ApiError(401, '로그인이 필요합니다.');
  return role;
}

function requireAdmin(req) {
  if (requireLogin(req) !== 'admin') throw new ApiError(403, '관리자만 할 수 있는 작업입니다.');
}

// ---------------------------------------------------------------------------
// 입력 검증
// ---------------------------------------------------------------------------

async function readBody(req) {
  if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) {
    throw new ApiError(415, 'Content-Type 은 application/json 이어야 합니다.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= 10000) chunks.push(chunk);
  }
  if (size > 10000) throw new ApiError(400, '요청이 너무 큽니다.');
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  } catch {
    data = null;
  }
  if (data === null || typeof data !== 'object') throw new ApiError(400, '잘못된 JSON 요청입니다.');
  return data;
}

function toInteger(value, min, max, message) {
  if (!Number.isInteger(value) || value < min || value > max) throw new ApiError(400, message);
  return value;
}

const toId = (value) => toInteger(value, 1, MAX_ID, '잘못된 ID 입니다.');

/** 앞뒤 공백을 제거하고 글자 수를 확인합니다. */
function parseText(value, max, message) {
  const text = typeof value === 'string' ? value.trim() : '';
  const length = [...text].length;
  if (length < 1 || length > max) throw new ApiError(400, message);
  return text;
}

function parseRule(body) {
  const title = parseText(body.title, TITLE_MAX, `규칙 이름은 1~${TITLE_MAX}자로 입력하세요.`);
  const message = `점수는 -${DELTA_MAX}~${DELTA_MAX} 사이의 0이 아닌 정수여야 합니다.`;
  const delta = toInteger(body.delta, -DELTA_MAX, DELTA_MAX, message);
  if (delta === 0) throw new ApiError(400, message);
  return [title, delta];
}

// ---------------------------------------------------------------------------
// 조회
// ---------------------------------------------------------------------------

const seasonDto = (row) => ({
  id: row.id,
  number: row.number,
  startPoints: row.start_points,
  currentPoints: row.current_points,
  goal: row.goal,
  startedAt: row.started_at,
  endedAt: row.ended_at,
  logCount: row.log_count,
});

const logDto = (row) => ({
  id: row.id,
  seasonId: row.season_id,
  seasonNumber: row.season_number,
  type: row.type,
  title: row.title,
  delta: row.delta,
  total: row.total,
  createdAt: row.created_at,
  undoneAt: row.undone_at,
});

function activeSeason() {
  const row = fetchOne('SELECT * FROM seasons WHERE ended_at IS NULL ORDER BY number DESC LIMIT 1');
  if (!row) throw new ApiError(500, '진행 중인 회차가 없습니다.');
  return row;
}

function queryLogs(seasonId, before, limit, includeUndone = false) {
  const where = [];
  const params = [];
  if (!includeUndone) where.push('l.undone_at IS NULL');
  if (seasonId !== null) {
    where.push('l.season_id = ?');
    params.push(seasonId);
  }
  if (before !== null) {
    where.push('l.id < ?');
    params.push(before);
  }
  const sql =
    'SELECT l.*, s.number AS season_number FROM logs l JOIN seasons s ON s.id = l.season_id' +
    (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
    ` ORDER BY l.id DESC LIMIT ${limit}`;
  return fetchAll(sql, ...params).map(logDto);
}

function buildStatus(role) {
  const seasons = fetchAll(`SELECT s.*,
      (SELECT COUNT(*) FROM logs l
        WHERE l.season_id = s.id AND l.type = 'rule' AND l.undone_at IS NULL) AS log_count
    FROM seasons s ORDER BY s.number DESC`).map(seasonDto);
  const season = seasons.find((item) => item.endedAt === null);
  if (!season) throw new ApiError(500, '진행 중인 회차가 없습니다.');
  const recentLogs = queryLogs(season.id, null, 5);
  const status = {
    appTitle: getAppTitle(),
    role,
    goal: season.goal,
    revision: Number(getSetting('revision')),
    season,
    seasons,
    rules: fetchAll('SELECT id, title, delta FROM rules ORDER BY id').map((row) => ({ ...row })),
    recentLogs,
    undoableLog: recentLogs[0]?.type === 'rule' ? recentLogs[0] : null,
  };
  if (role === 'admin') {
    status.defaultPasswords = {
      member: getSetting('member_default') === '1',
      admin: getSetting('admin_default') === '1',
    };
  }
  return status;
}

// ---------------------------------------------------------------------------
// 액션
// ---------------------------------------------------------------------------

const adminActions = {
  apply(body) {
    const ruleId = toId(body.ruleId);
    transaction(() => {
      const rule = fetchOne('SELECT * FROM rules WHERE id = ?', ruleId);
      if (!rule) throw new ApiError(404, '삭제되었거나 없는 규칙입니다.');
      const season = activeSeason();
      const total = season.current_points + rule.delta;
      run('UPDATE seasons SET current_points = ? WHERE id = ?', total, season.id);
      run(
        "INSERT INTO logs (season_id, type, title, delta, total, created_at) VALUES (?, 'rule', ?, ?, ?, ?)",
        season.id, rule.title, rule.delta, total, nowIso(),
      );
      bumpRevision();
    });
  },

  undo(body) {
    const logId = toId(body.logId);
    transaction(() => {
      const season = activeSeason();
      const last = fetchOne(
        'SELECT * FROM logs WHERE season_id = ? AND undone_at IS NULL ORDER BY id DESC LIMIT 1',
        season.id,
      );
      if (!last || last.type !== 'rule') throw new ApiError(409, '이번 회차에 되돌릴 기록이 없습니다.');
      if (last.id !== logId) throw new ApiError(409, '그 사이 기록이 변경되었습니다. 확인 후 다시 시도하세요.');
      run('UPDATE seasons SET current_points = ? WHERE id = ?', season.current_points - last.delta, season.id);
      // 기록은 지우지 않고 되돌린 시각만 남깁니다.
      run('UPDATE logs SET undone_at = ? WHERE id = ?', nowIso(), logId);
      bumpRevision();
    });
  },

  next_season(body) {
    const seasonId = toId(body.seasonId);
    transaction(() => {
      const season = activeSeason();
      if (season.id !== seasonId) throw new ApiError(409, '이미 다음 회차가 시작되었습니다.');
      if (season.current_points < season.goal) {
        throw new ApiError(409, `목표 ${season.goal}점을 달성해야 다음 회차를 시작할 수 있습니다.`);
      }
      const carry = Math.max(0, season.current_points - season.goal);
      const now = nowIso();
      run('UPDATE seasons SET ended_at = ? WHERE id = ?', now, seasonId);
      const { lastInsertRowid } = run(
        'INSERT INTO seasons (number, start_points, current_points, goal, started_at) VALUES (?, ?, ?, ?, ?)',
        season.number + 1, carry, carry, getGoalPoints(), now,
      );
      run(
        "INSERT INTO logs (season_id, type, title, delta, total, created_at) VALUES (?, 'carryover', ?, ?, ?, ?)",
        Number(lastInsertRowid), `${season.number}회차 이월 포인트`, carry, carry, now,
      );
      bumpRevision();
    });
  },

  // 진행 중인 회차의 점수와 기록만 지웁니다. 마감한 회차는 건드리지 않습니다.
  reset_season(body) {
    const seasonId = toId(body.seasonId);
    transaction(() => {
      const season = activeSeason();
      if (season.id !== seasonId) throw new ApiError(409, '그 사이 회차가 변경되었습니다. 확인 후 다시 시도하세요.');
      run('DELETE FROM logs WHERE season_id = ?', seasonId);
      run('UPDATE seasons SET start_points = 0, current_points = 0 WHERE id = ?', seasonId);
      bumpRevision();
    });
  },

  update_title(body) {
    const title = parseText(body.title, APP_TITLE_MAX, `제목은 1~${APP_TITLE_MAX}자로 입력하세요.`);
    transaction(() => {
      setSetting('app_title', title);
      bumpRevision();
    });
  },

  // 목표 점수는 진행 중인 회차부터 적용합니다. 마감한 회차의 목표는 바꾸지 않습니다.
  update_goal(body) {
    const message = `목표 점수는 ${GOAL_MIN}~${GOAL_MAX} 사이의 정수여야 합니다.`;
    const goal = toInteger(body.goal, GOAL_MIN, GOAL_MAX, message);
    transaction(() => {
      const season = activeSeason();
      setSetting('goal_points', goal);
      run('UPDATE seasons SET goal = ? WHERE id = ?', goal, season.id);
      bumpRevision();
    });
  },

  rule_create(body) {
    const [title, delta] = parseRule(body);
    transaction(() => {
      run('INSERT INTO rules (title, delta) VALUES (?, ?)', title, delta);
      bumpRevision();
    });
  },

  rule_update(body) {
    const id = toId(body.id);
    const [title, delta] = parseRule(body);
    transaction(() => {
      if (run('UPDATE rules SET title = ?, delta = ? WHERE id = ?', title, delta, id).changes === 0) {
        throw new ApiError(404, '삭제되었거나 없는 규칙입니다.');
      }
      bumpRevision();
    });
  },

  rule_delete(body) {
    const id = toId(body.id);
    transaction(() => {
      if (run('DELETE FROM rules WHERE id = ?', id).changes === 0) {
        throw new ApiError(404, '삭제되었거나 없는 규칙입니다.');
      }
      bumpRevision();
    });
  },

  async change_password(body, res) {
    const { target, currentPassword, newPassword } = body;
    if (target !== 'member' && target !== 'admin') throw new ApiError(400, '변경 대상이 올바르지 않습니다.');
    if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, getSetting('admin_hash'))) {
      await sleep(600);
      throw new ApiError(400, '현재 관리자 비밀번호가 올바르지 않습니다.');
    }
    if (
      typeof newPassword !== 'string' ||
      [...newPassword].length < PASSWORD_MIN ||
      Buffer.byteLength(newPassword) > PASSWORD_MAX_BYTES ||
      newPassword.includes('\0')
    ) {
      throw new ApiError(400, `새 비밀번호는 ${PASSWORD_MIN}자 이상, ${PASSWORD_MAX_BYTES}바이트 이하여야 합니다.`);
    }
    const other = target === 'admin' ? 'member' : 'admin';
    if (verifyPassword(newPassword, getSetting(`${other}_hash`))) {
      throw new ApiError(400, '멤버와 관리자 비밀번호는 서로 달라야 합니다.');
    }
    const hash = hashPassword(newPassword);
    transaction(() => {
      setSetting(`${target}_hash`, hash);
      setSetting(`${target}_ver`, Number(getSetting(`${target}_ver`)) + 1);
      setSetting(`${target}_default`, newPassword === DEFAULT_PASSWORDS[target] ? 1 : 0);
      bumpRevision();
    });
    if (target === 'admin') setTokenCookie(res, createToken('admin'), TOKEN_TTL);
  },
};

// ---------------------------------------------------------------------------
// 라우팅
// ---------------------------------------------------------------------------

const methods = {
  meta: 'GET',
  status: 'GET',
  logs: 'GET',
  login: 'POST',
  logout: 'POST',
  ...Object.fromEntries(Object.keys(adminActions).map((name) => [name, 'POST'])),
};

async function handle(req, res, url) {
  if (url.pathname !== '/api/index.php') throw new ApiError(404, '알 수 없는 요청입니다.');
  const action = url.searchParams.get('action') ?? '';
  if (!Object.hasOwn(methods, action)) throw new ApiError(404, '알 수 없는 요청입니다.');
  if (req.method !== methods[action]) {
    res.setHeader('Allow', methods[action]);
    throw new ApiError(405, '허용되지 않는 요청 방식입니다.');
  }
  const body = req.method === 'POST' ? await readBody(req) : {};

  // 로그인 화면에도 제목이 필요해 인증 없이 제공합니다.
  if (action === 'meta') return { appTitle: getAppTitle() };
  if (action === 'login') {
    const { password } = body;
    let role = null;
    if (typeof password === 'string' && password !== '' && Buffer.byteLength(password) <= PASSWORD_MAX_BYTES) {
      if (verifyPassword(password, getSetting('admin_hash'))) role = 'admin';
      else if (verifyPassword(password, getSetting('member_hash'))) role = 'member';
    }
    if (!role) {
      await sleep(600);
      throw new ApiError(401, '비밀번호가 올바르지 않습니다.');
    }
    setTokenCookie(res, createToken(role), TOKEN_TTL);
    return { role };
  }
  if (action === 'logout') {
    setTokenCookie(res, '', 0);
    return { ok: true };
  }
  if (action === 'status') return buildStatus(requireLogin(req));
  if (action === 'logs') {
    const role = requireLogin(req);
    const query = (key, min, max) => {
      const value = url.searchParams.get(key);
      if (value === null || value === '') return null;
      const message = '잘못된 조회 조건입니다.';
      if (!/^\d{1,10}$/.test(value)) throw new ApiError(400, message);
      return toInteger(Number(value), min, max, message);
    };
    const limit = query('limit', 1, 200) ?? 50;
    const includeUndone = query('includeUndone', 0, 1) === 1;
    if (includeUndone && role !== 'admin') throw new ApiError(403, '되돌린 기록은 관리자만 볼 수 있습니다.');
    const logs = queryLogs(query('season', 1, MAX_ID), query('before', 1, MAX_ID), limit + 1, includeUndone);
    return { logs: logs.slice(0, limit), hasMore: logs.length > limit };
  }

  requireAdmin(req);
  await adminActions[action](body, res);
  return buildStatus('admin');
}

const server = createServer(async (req, res) => {
  let status = 200;
  let payload;
  try {
    payload = await handle(req, res, new URL(req.url ?? '/', 'http://localhost'));
  } catch (error) {
    if (error instanceof ApiError) {
      status = error.status;
      payload = { error: error.message };
    } else {
      console.error(error);
      status = 500;
      payload = { error: '서버 오류가 발생했습니다.' };
    }
  }
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
});

server.on('error', (error) => {
  console.error(error.code === 'EADDRINUSE' ? `[api] ${PORT} 포트가 이미 사용 중입니다.` : error);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[api] http://127.0.0.1:${PORT}/api/index.php  (DB: ${join(dataDir, 'points.db')})`);
});
