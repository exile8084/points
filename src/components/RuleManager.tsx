import { ListChecks, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Mutate } from '../hooks/usePoints';
import { api } from '../lib/api';
import { formatDelta } from '../lib/format';
import type { Rule } from '../lib/types';
import type { Confirmation } from './ConfirmDialog';

interface FormProps {
  initial?: Rule;
  busy: boolean;
  onSubmit: (title: string, delta: number) => Promise<boolean>;
  onCancel?: () => void;
}

/** 모바일 숫자 키패드에는 '-' 가 없어 적립/차감을 버튼으로 고릅니다. */
function RuleForm({ initial, busy, onSubmit, onCancel }: FormProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [positive, setPositive] = useState((initial?.delta ?? 1) > 0);
  const [amount, setAmount] = useState(initial ? String(Math.abs(initial.delta)) : '');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const delta = (positive ? 1 : -1) * Number(amount);
    if ((await onSubmit(title.trim(), delta)) && !initial) {
      setTitle('');
      setAmount('');
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3">
      <label className="text-sm font-semibold">
        규칙 이름
        <input
          className="input mt-1 font-normal"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="예: 인사하기"
          maxLength={40}
          required
          autoFocus={Boolean(initial)}
        />
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="적립 또는 차감" className="flex shrink-0 rounded-xl border border-slate-300 bg-white p-1">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={positive === value}
              onClick={() => setPositive(value)}
              className={`flex min-h-10 items-center gap-1 rounded-lg px-3 text-sm font-semibold whitespace-nowrap ${
                positive === value ? (value ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white') : 'text-slate-600'
              }`}
            >
              {value ? <Plus className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
              {value ? '적립' : '차감'}
            </button>
          ))}
        </div>
        <label className="min-w-24 flex-1 text-sm font-semibold">
          점수
          <input
            className="input mt-1 font-normal"
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="5"
            required
          />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            취소
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy || !title.trim() || !amount}>
          {initial ? '저장' : '규칙 추가'}
        </button>
      </div>
    </form>
  );
}

interface Props {
  rules: Rule[];
  busy: boolean;
  mutate: Mutate;
  confirm: (confirmation: Confirmation) => void;
}

export function RuleManager({ rules, busy, mutate, confirm }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null);

  const askDelete = (rule: Rule) =>
    confirm({
      title: '규칙을 삭제할까요?',
      message: `'${rule.title} ${formatDelta(rule.delta)}' 규칙을 삭제합니다. 이미 쌓인 기록은 유지됩니다.`,
      confirmLabel: '삭제',
      danger: true,
      onConfirm: () =>
        void mutate(
          () => api.deleteRule(rule.id),
          () => '규칙을 삭제했습니다.',
        ),
    });

  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <ListChecks className="size-5 text-indigo-600" aria-hidden /> 규칙 관리
      </h2>

      <ul className="mt-2 mb-4 divide-y divide-slate-100">
        {rules.map((rule) => (
          <li key={rule.id} className="py-2">
            {editingId === rule.id ? (
              <RuleForm
                initial={rule}
                busy={busy}
                onCancel={() => setEditingId(null)}
                onSubmit={async (title, delta) => {
                  const saved = await mutate(
                    () => api.updateRule(rule.id, title, delta),
                    () => '규칙을 저장했습니다.',
                  );
                  if (saved) setEditingId(null);
                  return saved;
                }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <span
                  className={`min-w-14 shrink-0 rounded-lg px-2 py-1 text-center text-sm font-bold whitespace-nowrap tabular-nums ${
                    rule.delta > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {formatDelta(rule.delta)}
                </span>
                <span className="min-w-0 flex-1 font-medium break-words">{rule.title}</span>
                <button
                  type="button"
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                  aria-label={`${rule.title} 수정`}
                  onClick={() => setEditingId(rule.id)}
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  aria-label={`${rule.title} 삭제`}
                  disabled={busy}
                  onClick={() => askDelete(rule)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
        {rules.length === 0 && <li className="py-6 text-center text-sm text-slate-500">등록된 규칙이 없습니다.</li>}
      </ul>

      <h3 className="mb-2 text-sm font-bold text-slate-700">새 규칙</h3>
      <RuleForm
        busy={busy}
        onSubmit={(title, delta) =>
          mutate(
            () => api.createRule(title, delta),
            () => '규칙을 추가했습니다.',
          )
        }
      />
    </section>
  );
}
