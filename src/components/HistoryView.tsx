import { Archive, History, LoaderCircle, Square, SquareCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { formatDate } from '../lib/format';
import type { LogEntry, Role, Season } from '../lib/types';
import { LogList } from './LogList';

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

interface Props {
  seasons: Season[];
  role: Role;
  revision: number;
  onUnauthorized: () => void;
}

export function HistoryView({ seasons, role, revision, onUnauthorized }: Props) {
  const [filter, setFilter] = useState<number | undefined>(undefined);
  const [showUndone, setShowUndone] = useState(false);
  const isAdmin = role === 'admin';
  const includeUndone = isAdmin && showUndone;
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // 가장 마지막 요청의 응답만 반영합니다.
  const latest = useRef(0);
  const loaded = useRef(0);
  const pastSeasons = seasons.filter((season) => season.endedAt !== null);

  const load = useCallback(
    async (season: number | undefined, withUndone: boolean, before?: number) => {
      const requestId = ++latest.current;
      setLoading(true);
      setError(null);
      try {
        // 새로 고칠 때는 이미 펼쳐 본 만큼 다시 불러옵니다.
        const limit = before
          ? PAGE_SIZE
          : Math.min(MAX_PAGE_SIZE, Math.max(PAGE_SIZE, loaded.current));
        const page = await api.logs({ season, before, limit, includeUndone: withUndone ? 1 : undefined });
        if (requestId !== latest.current) return;
        setLogs((previous) => {
          const next = before ? [...previous, ...page.logs] : page.logs;
          loaded.current = next.length;
          return next;
        });
        setHasMore(page.hasMore);
      } catch (reason) {
        if (requestId !== latest.current) return;
        if (reason instanceof ApiError && reason.status === 401) onUnauthorized();
        else setError(reason instanceof Error ? reason.message : '기록을 불러오지 못했습니다.');
      } finally {
        if (requestId === latest.current) setLoading(false);
      }
    },
    [onUnauthorized],
  );

  useEffect(() => {
    void load(filter, includeUndone);
  }, [filter, includeUndone, revision, load]);

  // 조회 조건이 바뀌면 첫 페이지부터 다시 보여 줍니다.
  const clearList = () => {
    loaded.current = 0;
    setLogs([]);
    setHasMore(false);
    setLoading(true);
  };

  const changeFilter = (next: number | undefined) => {
    if (next === filter) return;
    clearList();
    setFilter(next);
  };

  const toggleUndone = () => {
    clearList();
    setShowUndone((previous) => !previous);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-5">
      <section className="card min-w-0 lg:col-span-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <History className="size-5 text-slate-500" aria-hidden /> 점수 기록
          </h2>
          <select
            aria-label="회차 선택"
            className="input w-auto"
            value={filter ?? ''}
            onChange={(event) => changeFilter(event.target.value ? Number(event.target.value) : undefined)}
          >
            <option value="">전체 회차</option>
            {seasons.map((season) => (
              <option key={season.id} value={season.id}>
                {season.number}회차{season.endedAt === null ? ' (진행 중)' : ''}
              </option>
            ))}
          </select>
        </div>

        {isAdmin && (
          <button
            type="button"
            aria-pressed={showUndone}
            onClick={toggleUndone}
            className={`btn mt-3 w-full border sm:w-auto ${
              showUndone
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showUndone ? <SquareCheck className="size-4" aria-hidden /> : <Square className="size-4" aria-hidden />}
            되돌린 기록 포함
          </button>
        )}

        {logs.length > 0 && <LogList logs={logs} showSeason={filter === undefined} />}
        {!loading && !error && logs.length === 0 && (
          <p className="py-10 text-center text-sm text-slate-500">아직 기록이 없습니다.</p>
        )}
        {error && (
          <div role="alert" className="py-4 text-center text-sm text-rose-600">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary mt-2" onClick={() => void load(filter, includeUndone)}>
              다시 시도
            </button>
          </div>
        )}
        {loading && logs.length === 0 && (
          <LoaderCircle className="mx-auto my-8 size-8 animate-spin text-indigo-500" aria-label="불러오는 중" />
        )}
        {hasMore && (
          <button
            type="button"
            className="btn btn-secondary mt-2 w-full"
            disabled={loading}
            onClick={() => void load(filter, includeUndone, logs[logs.length - 1]?.id)}
          >
            {loading ? '불러오는 중…' : '더 보기'}
          </button>
        )}
      </section>

      <section className="card min-w-0 lg:col-span-2">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Archive className="size-5 text-slate-500" aria-hidden /> 지난 회차
        </h2>
        {pastSeasons.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">아직 마감한 회차가 없습니다.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {pastSeasons.map((season) => (
              <li key={season.id}>
                <button
                  type="button"
                  aria-pressed={filter === season.id}
                  onClick={() => changeFilter(filter === season.id ? undefined : season.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    filter === season.id
                      ? 'border-indigo-500 bg-indigo-50'
                      : 'border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <span className="flex flex-wrap items-center justify-between gap-x-2">
                    <strong>{season.number}회차</strong>
                    <span className="font-bold text-amber-700 tabular-nums">최종 {season.currentPoints}점</span>
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    {formatDate(season.startedAt)} ~ {season.endedAt && formatDate(season.endedAt)}
                  </span>
                  <span className="block text-xs text-slate-500">
                    목표 {season.goal}점 · 적용 {season.logCount}건 · 다음 회차로{' '}
                    {Math.max(0, season.currentPoints - season.goal)}점 이월
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
