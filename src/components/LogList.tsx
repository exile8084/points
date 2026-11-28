import { CornerDownRight, Undo2 } from 'lucide-react';
import { formatDateTime, formatDelta } from '../lib/format';
import type { LogEntry } from '../lib/types';

interface Props {
  logs: LogEntry[];
  showSeason?: boolean;
  /** 되돌리기 버튼을 표시할 기록 */
  undoableId?: number | null;
  busy?: boolean;
  onUndo?: () => void;
}

export function LogList({ logs, showSeason = false, undoableId = null, busy = false, onUndo }: Props) {
  return (
    <ul className="divide-y divide-slate-100">
      {logs.map((log) => {
        const carryover = log.type === 'carryover';
        return (
          <li key={log.id} className="flex items-center gap-3 py-3">
            <span
              className={`flex h-9 min-w-14 shrink-0 items-center justify-center rounded-lg px-2 text-sm font-bold whitespace-nowrap tabular-nums ${
                carryover
                  ? 'bg-sky-100 text-sky-800'
                  : log.delta > 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
              }`}
            >
              {formatDelta(log.delta)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 font-semibold">
                {carryover && <CornerDownRight className="size-4 shrink-0 text-sky-600" aria-hidden />}
                <span className="min-w-0 break-words">{log.title}</span>
              </p>
              <p className="text-xs text-slate-500">
                {showSeason && `${log.seasonNumber}회차 · `}
                <time dateTime={log.createdAt}>{formatDateTime(log.createdAt)}</time>
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold whitespace-nowrap tabular-nums">{log.total}점</p>
              {log.id === undoableId && onUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={busy}
                  className="mt-1 inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-2 text-xs font-semibold whitespace-nowrap text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Undo2 className="size-3.5" aria-hidden /> 되돌리기
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
