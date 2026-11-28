import { Eye, LogOut, ShieldCheck, Star } from 'lucide-react';
import type { Role } from '../lib/types';

export function Header({ role, onLogout }: { role: Role; onLogout: () => void }) {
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
        <h1 className="mr-auto text-lg font-bold whitespace-nowrap">포인트 적립</h1>
        <span
          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${
            isAdmin ? 'bg-amber-300 text-amber-950' : 'bg-sky-100 text-sky-800'
          }`}
        >
          {isAdmin ? <ShieldCheck className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          {isAdmin ? '관리자 모드' : '멤버 · 읽기 전용'}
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
