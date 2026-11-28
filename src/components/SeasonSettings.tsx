import { RotateCcw } from 'lucide-react';
import type { Season } from '../lib/types';

interface Props {
  season: Season;
  busy: boolean;
  onReset: () => void;
}

export function SeasonSettings({ season, busy, onReset }: Props) {
  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <RotateCcw className="size-5 text-rose-600" aria-hidden /> 회차 초기화
      </h2>
      <p className="mt-2 text-sm text-slate-600">
        진행 중인 {season.number}회차의 점수와 기록을 모두 지우고 0점부터 다시 시작합니다. 마감한 지난 회차는
        유지됩니다.
      </p>
      <button type="button" className="btn btn-danger mt-4 w-full" disabled={busy} onClick={onReset}>
        현재 회차 초기화
      </button>
    </section>
  );
}
