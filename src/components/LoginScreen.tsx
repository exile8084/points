import { Eye, EyeOff, LoaderCircle, LogIn, Star } from 'lucide-react';
import { useState, type FormEvent } from 'react';

interface Props {
  appTitle: string;
  notice: string | null;
  onLogin: (password: string) => Promise<void>;
}

export function LoginScreen({ appTitle, notice, onLogin }: Props) {
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      await onLogin(password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '로그인에 실패했습니다.');
      setPending(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-linear-to-br from-indigo-600 to-violet-700 p-4">
      <form onSubmit={submit} className="w-full max-w-sm min-w-0 rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-indigo-600">
            <Star className="size-9 fill-yellow-300 text-yellow-300" aria-hidden />
          </span>
          <h1 className="text-2xl font-bold break-words">{appTitle}</h1>
          <p className="mt-1 text-sm text-slate-500">함께 모아 목표 점수를 달성해요</p>
        </div>

        {notice && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{notice}</p>}

        <label htmlFor="password" className="mb-2 block text-sm font-semibold">
          비밀번호
        </label>
        <div className="relative">
          <input
            id="password"
            type={visible ? 'text' : 'password'}
            className="input pr-12"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            autoFocus
            required
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-slate-400 hover:text-slate-700"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'}
          >
            {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-600">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary mt-5 w-full" disabled={pending || !password}>
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />}
          들어가기
        </button>
        <p className="mt-4 text-center text-xs text-slate-500">
          멤버 비밀번호는 보기 전용, 관리자 비밀번호는 점수 관리가 가능합니다.
        </p>
      </form>
    </main>
  );
}
