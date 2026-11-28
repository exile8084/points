import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Mutate } from '../hooks/usePoints';
import { api } from '../lib/api';
import type { Role } from '../lib/types';

export function PasswordSettings({ busy, mutate }: { busy: boolean; mutate: Mutate }) {
  const [target, setTarget] = useState<Role>('member');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const mismatch = repeat !== '' && next !== repeat;
  const label = target === 'admin' ? '관리자' : '멤버';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (next !== repeat) return;
    const saved = await mutate(
      () => api.changePassword(target, current, next),
      () => `${label} 비밀번호를 변경했습니다.`,
    );
    if (saved) {
      setCurrent('');
      setNext('');
      setRepeat('');
    }
  };

  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <KeyRound className="size-5 text-indigo-600" aria-hidden /> 비밀번호 변경
      </h2>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className="text-sm font-semibold">
          변경 대상
          <select
            className="input mt-1 font-normal"
            value={target}
            onChange={(event) => setTarget(event.target.value as Role)}
          >
            <option value="member">멤버 비밀번호</option>
            <option value="admin">관리자 비밀번호</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          현재 관리자 비밀번호
          <input
            className="input mt-1 font-normal"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            required
          />
        </label>
        <label className="text-sm font-semibold">
          새 {label} 비밀번호 (4자 이상)
          <input
            className="input mt-1 font-normal"
            type="password"
            autoComplete="new-password"
            minLength={4}
            maxLength={72}
            value={next}
            onChange={(event) => setNext(event.target.value)}
            required
          />
        </label>
        <label className="text-sm font-semibold">
          새 비밀번호 확인
          <input
            className="input mt-1 font-normal"
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(event) => setRepeat(event.target.value)}
            aria-invalid={mismatch}
            required
          />
        </label>
        {mismatch && <p className="text-sm text-rose-600">새 비밀번호가 서로 다릅니다.</p>}
        <button type="submit" className="btn btn-primary" disabled={busy || !current || !next || next !== repeat}>
          변경하기
        </button>
        <p className="text-xs text-slate-500">
          변경하면 해당 비밀번호로 로그인한 다른 기기는 모두 로그아웃됩니다.
        </p>
      </form>
    </section>
  );
}
