import { Eye, ListChecks, Zap } from 'lucide-react';
import { formatDelta } from '../lib/format';
import type { Rule } from '../lib/types';

interface Props {
  rules: Rule[];
  isAdmin: boolean;
  busy: boolean;
  onApply: (rule: Rule) => void;
  onManage: () => void;
}

export function RulePanel({ rules, isAdmin, busy, onApply, onManage }: Props) {
  const groups = [
    { title: '적립', items: rules.filter((rule) => rule.delta > 0), positive: true },
    { title: '차감', items: rules.filter((rule) => rule.delta < 0), positive: false },
  ].filter((group) => group.items.length > 0);

  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        {isAdmin ? (
          <Zap className="size-5 text-indigo-600" aria-hidden />
        ) : (
          <ListChecks className="size-5 text-slate-500" aria-hidden />
        )}
        {isAdmin ? '점수 적용' : '점수 규칙'}
      </h2>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
        {!isAdmin && <Eye className="size-4" aria-hidden />}
        {isAdmin ? '버튼을 누르면 바로 반영됩니다.' : '점수는 관리자만 적용할 수 있습니다.'}
      </p>

      {groups.length === 0 && (
        <div className="mt-4 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
          <p>등록된 규칙이 없습니다.</p>
          {isAdmin && (
            <button type="button" className="btn btn-primary mt-3" onClick={onManage}>
              규칙 추가하기
            </button>
          )}
        </div>
      )}

      {groups.map((group) => (
        <div key={group.title} className="mt-4">
          <h3 className={`mb-2 text-sm font-bold ${group.positive ? 'text-emerald-700' : 'text-rose-700'}`}>
            {group.title}
          </h3>
          <ul className={isAdmin ? 'grid grid-cols-2 gap-2 sm:grid-cols-3' : 'divide-y divide-slate-100'}>
            {group.items.map((rule) => (
              <li key={rule.id} className="min-w-0">
                {isAdmin ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onApply(rule)}
                    className={`flex h-full min-h-20 w-full min-w-0 flex-col items-center justify-center rounded-xl border-2 p-3 transition active:scale-95 disabled:opacity-50 ${
                      group.positive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-500'
                        : 'border-rose-200 bg-rose-50 text-rose-900 hover:border-rose-500'
                    }`}
                  >
                    <span className="text-2xl font-extrabold tabular-nums">{formatDelta(rule.delta)}</span>
                    <span className="max-w-full text-sm font-semibold break-words">{rule.title}</span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 break-words">{rule.title}</span>
                    <span
                      className={`shrink-0 font-bold whitespace-nowrap tabular-nums ${group.positive ? 'text-emerald-700' : 'text-rose-700'}`}
                    >
                      {formatDelta(rule.delta)}
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
