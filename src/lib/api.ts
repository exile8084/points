import type { LogPage, Role, Status } from './types';

// 웹 루트 배포 시 /api/index.php, 하위 폴더 배포 시 ./api/index.php 로 해석됩니다.
const ENDPOINT = `${import.meta.env.BASE_URL}api/index.php`;

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(action: string, options: { body?: object; query?: Record<string, number> } = {}): Promise<T> {
  const params = new URLSearchParams({ action });
  for (const [key, value] of Object.entries(options.query ?? {})) params.set(key, String(value));

  let response: Response;
  try {
    response = await fetch(`${ENDPOINT}?${params}`, {
      method: options.body ? 'POST' : 'GET',
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ApiError(0, '서버에 연결할 수 없습니다. 네트워크 상태를 확인하세요.');
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || data === null || typeof data !== 'object') {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String(data.error)
        : `서버 응답을 읽을 수 없습니다 (HTTP ${response.status}). API 서버와 PHP 설정을 확인하세요.`;
    throw new ApiError(response.status, message);
  }
  return data as T;
}

export const api = {
  meta: () => request<{ appTitle: string }>('meta'),
  login: (password: string) => request<{ role: Role }>('login', { body: { password } }),
  logout: () => request<{ ok: true }>('logout', { body: {} }),
  status: () => request<Status>('status'),
  /** includeUndone 은 관리자만 사용할 수 있습니다. */
  logs: (query: { season?: number; before?: number; limit?: number; includeUndone?: 1 }) =>
    request<LogPage>('logs', { query: JSON.parse(JSON.stringify(query)) }),
  apply: (ruleId: number) => request<Status>('apply', { body: { ruleId } }),
  undo: (logId: number) => request<Status>('undo', { body: { logId } }),
  nextSeason: (seasonId: number) => request<Status>('next_season', { body: { seasonId } }),
  resetSeason: (seasonId: number) => request<Status>('reset_season', { body: { seasonId } }),
  updateTitle: (title: string) => request<Status>('update_title', { body: { title } }),
  updateGoal: (goal: number) => request<Status>('update_goal', { body: { goal } }),
  createRule: (title: string, delta: number) => request<Status>('rule_create', { body: { title, delta } }),
  updateRule: (id: number, title: string, delta: number) =>
    request<Status>('rule_update', { body: { id, title, delta } }),
  deleteRule: (id: number) => request<Status>('rule_delete', { body: { id } }),
  changePassword: (target: Role, currentPassword: string, newPassword: string) =>
    request<Status>('change_password', { body: { target, currentPassword, newPassword } }),
};

/** SQLite 파일이 웹에서 그대로 내려받아지는지 확인합니다. (Nginx 는 .htaccess 를 무시) */
export async function isDatabaseExposed(): Promise<boolean> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}api/data/points.db`, {
      method: 'HEAD',
      cache: 'no-store',
    });
    return response.ok && !(response.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
}
