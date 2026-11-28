export type Role = 'member' | 'admin';

export interface Season {
  id: number;
  number: number;
  startPoints: number;
  currentPoints: number;
  startedAt: string;
  endedAt: string | null;
  /** 규칙 적용 기록 수 (이월 기록 제외) */
  logCount: number;
}

export interface Rule {
  id: number;
  title: string;
  delta: number;
}

export interface LogEntry {
  id: number;
  seasonId: number;
  seasonNumber: number;
  type: 'rule' | 'carryover';
  title: string;
  delta: number;
  total: number;
  createdAt: string;
}

export interface Status {
  appTitle: string;
  role: Role;
  goal: number;
  /** 데이터가 바뀔 때마다 증가 */
  revision: number;
  season: Season;
  /** 진행 중인 회차를 포함한 전체 회차 (최신순) */
  seasons: Season[];
  rules: Rule[];
  recentLogs: LogEntry[];
  undoableLog: LogEntry | null;
  /** 관리자에게만 제공 */
  defaultPasswords?: Record<Role, boolean>;
}

export interface LogPage {
  logs: LogEntry[];
  hasMore: boolean;
}
