import { Target } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Mutate } from '../hooks/usePoints';
import { api } from '../lib/api';
import { GOAL_MAX, GOAL_MIN } from '../lib/goal';
import type { Season } from '../lib/types';

interface Props {
  season: Season;
  busy: boolean;
  mutate: Mutate;
}

export function GoalSettings({ season, busy, mutate }: Props) {
  // 수정 중이 아니면(null) 서버의 최신 목표를 보여 줍니다.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? String(season.goal);
  const goal = Number(value);
  const valid = Number.isInteger(goal) && goal >= GOAL_MIN && goal <= GOAL_MAX;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await mutate(
      () => api.updateGoal(goal),
      (next) => `목표 점수를 ${next.season.goal}점으로 변경했습니다.`,
    );
    if (saved) setDraft(null);
  };

  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Target className="size-5 text-indigo-600" aria-hidden /> 목표 점수 설정
      </h2>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className="text-sm font-semibold">
          목표 점수 ({GOAL_MIN}~{GOAL_MAX})
          <input
            type="number"
            inputMode="numeric"
            className="input mt-1 font-normal"
            value={value}
            onChange={(event) => setDraft(event.target.value)}
            min={GOAL_MIN}
            max={GOAL_MAX}
            step={1}
            required
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !valid || goal === season.goal}>
          목표 저장
        </button>
        <p className="text-xs text-slate-500">
          진행 중인 {season.number}회차부터 적용됩니다. 마감한 회차의 목표는 바뀌지 않습니다.
        </p>
      </form>
    </section>
  );
}
