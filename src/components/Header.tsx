import { Eye, LogOut, ShieldCheck, Star } from 'lucide-react';
import type { Role } from '../lib/types';

interface Props {
  appTitle: string;
  role: Role;
  onLogout: () => void;
}

export function Header({ appTitle, role, onLogout }: Props) {
  const isAdmin = role === 'admin';

  return (
    <header
      className={`sticky top-0 z-10 border-b ${
        isAdmin ? 'border-indigo-800 bg-indigo-700 text-white' : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 ring-1 ring-white/30">
          <Star className="size-5 fill-yellow-300 text-yellow-300" aria-hidden />
        </span>
        {/* 긴 제목은 두 줄까지 보여 주고 나머지는 말줄임 처리합니다. */}
        <h1 className="line-clamp-2 min-w-0 flex-1 text-base leading-tight font-bold sm:text-lg" title={appTitle}>
          {appTitle}
        </h1>
        <span
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap sm:px-3 ${
            isAdmin ? 'bg-amber-300 text-amber-950' : 'bg-sky-100 text-sky-800'
          }`}
        >
          {isAdmin ? <ShieldCheck className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          {/* 좁은 화면에서는 제목 자리를 위해 짧게 표시합니다. */}
          {isAdmin ? (
            <span>
              관리자<span className="hidden sm:inline"> 모드</span>
            </span>
          ) : (
            <span>
              <span className="hidden sm:inline">멤버 · </span>읽기 전용
            </span>
          )}
        </span>
        <button
          type="button"
          onClick={onLogout}
          aria-label="로그아웃"
          title="로그아웃"
          className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
            isAdmin ? 'hover:bg-white/15' : 'text-slate-500 hover:bg-slate-100'
          }`}
        >
          <LogOut className="size-5" aria-hidden />
        </button>
      </div>
    </header>
  );
}
