import { Type } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Mutate } from '../hooks/usePoints';
import { api } from '../lib/api';
import { APP_TITLE_MAX } from '../lib/appTitle';

interface Props {
  appTitle: string;
  busy: boolean;
  mutate: Mutate;
}

export function TitleSettings({ appTitle, busy, mutate }: Props) {
  // 수정 중이 아니면(null) 서버의 최신 제목을 보여 줍니다.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? appTitle;
  const title = value.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const saved = await mutate(
      () => api.updateTitle(title),
      () => '제목을 변경했습니다.',
    );
    if (saved) setDraft(null);
  };

  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Type className="size-5 text-indigo-600" aria-hidden /> 제목 설정
      </h2>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className="text-sm font-semibold">
          앱 제목 ({APP_TITLE_MAX}자 이하)
          <input
            className="input mt-1 font-normal"
            value={value}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={APP_TITLE_MAX}
            required
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !title || title === appTitle}>
          제목 저장
        </button>
        <p className="text-xs text-slate-500">상단 제목, 로그인 화면, 브라우저 탭에 표시됩니다.</p>
      </form>
    </section>
  );
}
