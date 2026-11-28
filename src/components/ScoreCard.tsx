import { ArrowRight, PartyPopper, Target, Trophy } from 'lucide-react';
import { formatDate } from '../lib/format';
import type { Season } from '../lib/types';

interface Props {
  season: Season;
  isAdmin: boolean;
  busy: boolean;
  onNextSeason: () => void;
}

export function ScoreCard({ season, isAdmin, busy, onNextSeason }: Props) {
  const { currentPoints: points, goal } = season;
  const achieved = points >= goal;
  // 먼저 100 을 곱해야 29/100 이 28% 로 내림되는 부동소수점 오차가 없습니다.
  const percent = Math.min(100, Math.max(0, (points * 100) / goal));

  return (
    <section className={`card ${achieved ? 'border-amber-300 bg-linear-to-b from-amber-50 to-white' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-bold text-indigo-700">
          {season.number}회차
        </h2>
        <p className="text-xs text-slate-500">{formatDate(season.startedAt)} 시작</p>
      </div>

      <div className="py-6 text-center">
        <p className="text-sm font-medium text-slate-500">우리의 현재 점수</p>
        <p className="mt-1 flex flex-wrap items-baseline justify-center gap-x-2">
          <span
            className={`max-w-full text-7xl font-extrabold tracking-tight break-all tabular-nums sm:text-8xl ${
              achieved ? 'text-amber-600' : points < 0 ? 'text-rose-600' : 'text-indigo-700'
            }`}
          >
            {points}
          </span>
          <span className="text-xl font-semibold whitespace-nowrap text-slate-400">/ {goal}점</span>
        </p>
      </div>

      <div
        role="progressbar"
        aria-label="목표 달성률"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={Math.min(goal, Math.max(0, points))}
        aria-valuetext={`${points}점 / ${goal}점`}
        className="h-5 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-700 ${
            achieved ? 'bg-linear-to-r from-amber-400 to-orange-500' : 'bg-linear-to-r from-indigo-500 to-violet-500'
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-sm">
        <span className="font-semibold text-slate-700">{Math.floor(percent)}%</span>
        <span className="flex items-center gap-1 text-slate-500">
          <Target className="size-4" aria-hidden />
          {achieved ? `초과 ${points - goal}점` : `목표까지 ${goal - points}점`}
        </span>
      </div>

      {achieved && (
        <div role="status" className="mt-5 rounded-2xl bg-amber-100 p-4 text-center text-amber-950">
          <Trophy className="mx-auto mb-2 size-10 text-amber-600" aria-hidden />
          <p className="flex items-center justify-center gap-2 text-xl font-extrabold">
            목표 달성! <PartyPopper className="size-5" aria-hidden />
          </p>
          <p className="mt-1 text-sm">
            {isAdmin
              ? `다음 회차를 시작하면 초과한 ${points - goal}점이 이월됩니다.`
              : '관리자가 다음 회차를 시작하면 초과 점수가 이월됩니다.'}
          </p>
          {isAdmin && (
            <button
              type="button"
              className="btn mt-3 w-full bg-amber-600 text-white hover:bg-amber-700 sm:w-auto"
              onClick={onNextSeason}
              disabled={busy}
            >
              다음 회차 시작 <ArrowRight className="size-4" aria-hidden />
            </button>
          )}
        </div>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">시작 점수 (이월)</dt>
          <dd className="text-lg font-bold tabular-nums">{season.startPoints}점</dd>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <dt className="text-xs text-slate-500">이번 회차 적용</dt>
          <dd className="text-lg font-bold tabular-nums">{season.logCount}건</dd>
        </div>
      </dl>
    </section>
  );
}
