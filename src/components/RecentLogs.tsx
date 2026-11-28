import { ArrowRight, Clock } from 'lucide-react';
import type { LogEntry } from '../lib/types';
import { LogList } from './LogList';

interface Props {
  logs: LogEntry[];
  undoableId: number | null;
  busy: boolean;
  onUndo: () => void;
  onShowAll: () => void;
}

export function RecentLogs({ logs, undoableId, busy, onUndo, onShowAll }: Props) {
  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Clock className="size-5 text-slate-500" aria-hidden /> 최근 기록
      </h2>
      {logs.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">이번 회차에는 아직 기록이 없습니다.</p>
      ) : (
        <LogList logs={logs} undoableId={undoableId} busy={busy} onUndo={onUndo} />
      )}
      <button type="button" className="btn btn-secondary mt-2 w-full" onClick={onShowAll}>
        전체 기록 보기 <ArrowRight className="size-4" aria-hidden />
      </button>
    </section>
  );
}
