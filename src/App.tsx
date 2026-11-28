import { History, House, LoaderCircle, RefreshCw, Settings, ShieldAlert, TriangleAlert, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog, type Confirmation } from './components/ConfirmDialog';
import { GoalSettings } from './components/GoalSettings';
import { Header } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { LoginScreen } from './components/LoginScreen';
import { PasswordSettings } from './components/PasswordSettings';
import { RecentLogs } from './components/RecentLogs';
import { RuleManager } from './components/RuleManager';
import { RulePanel } from './components/RulePanel';
import { ScoreCard } from './components/ScoreCard';
import { SeasonSettings } from './components/SeasonSettings';
import { TitleSettings } from './components/TitleSettings';
import { ToastMessage } from './components/ToastMessage';
import { usePoints } from './hooks/usePoints';
import { api, isDatabaseExposed } from './lib/api';
import { formatDelta } from './lib/format';

type Tab = 'home' | 'history' | 'manage';

const TABS = [
  { id: 'home', label: '홈', icon: House },
  { id: 'history', label: '기록', icon: History },
  { id: 'manage', label: '관리', icon: Settings },
] as const;

export default function App() {
  const points = usePoints();
  const { appTitle, auth, status, busy, mutate, refresh, connectionError } = points;
  const [tab, setTab] = useState<Tab>('home');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [exposed, setExposed] = useState(false);
  const isAdmin = status?.role === 'admin';
  const closeConfirmation = useCallback(() => setConfirmation(null), []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void isDatabaseExposed().then((result) => {
      if (!cancelled) setExposed(result);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  useEffect(() => {
    document.title = appTitle;
  }, [appTitle]);

  useEffect(() => {
    if (auth === 'anonymous') {
      setTab('home');
      setConfirmation(null);
    }
  }, [auth]);

  if (auth === 'anonymous') {
    return <LoginScreen appTitle={appTitle} notice={points.notice} onLogin={points.login} />;
  }

  if (!status) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        {connectionError ? (
          <>
            <WifiOff className="size-10 text-slate-400" aria-hidden />
            <p role="alert" className="max-w-sm text-slate-600">
              {connectionError}
            </p>
            <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
              <RefreshCw className="size-4" aria-hidden /> 다시 시도
            </button>
          </>
        ) : (
          <>
            <LoaderCircle className="size-10 animate-spin text-indigo-500" aria-hidden />
            <p className="text-slate-500">불러오는 중…</p>
          </>
        )}
      </main>
    );
  }

  const activeTab: Tab = tab === 'manage' && !isAdmin ? 'home' : tab;
  const { season, undoableLog, defaultPasswords } = status;

  const askNextSeason = () => {
    const carry = Math.max(0, season.currentPoints - season.goal);
    setConfirmation({
      title: `${season.number + 1}회차를 시작할까요?`,
      message: `${season.number}회차를 마감하고, 초과한 ${carry}점을 이월해 새 회차를 시작합니다. 마감한 회차는 되돌릴 수 없습니다.`,
      confirmLabel: '다음 회차 시작',
      onConfirm: () =>
        void mutate(
          () => api.nextSeason(season.id),
          (next) => `${next.season.number}회차를 시작했습니다. 이월 ${next.season.startPoints}점`,
        ),
    });
  };

  const askUndo = () => {
    if (!undoableLog) return;
    setConfirmation({
      title: '마지막 기록을 되돌릴까요?',
      message: `'${undoableLog.title} ${formatDelta(undoableLog.delta)}' 기록을 취소하고 점수를 ${season.currentPoints - undoableLog.delta}점으로 되돌립니다.`,
      confirmLabel: '되돌리기',
      danger: true,
      onConfirm: () =>
        void mutate(
          () => api.undo(undoableLog.id),
          (next) => `되돌렸습니다. 현재 ${next.season.currentPoints}점`,
        ),
    });
  };

  const askResetSeason = () => {
    setConfirmation({
      title: `${season.number}회차를 초기화할까요?`,
      message: `${season.number}회차의 점수(현재 ${season.currentPoints}점, 이월 점수 포함)와 기록이 모두 삭제되고 0점이 됩니다. 마감한 지난 회차는 그대로 유지됩니다. 초기화는 되돌릴 수 없습니다.`,
      confirmLabel: '초기화',
      danger: true,
      onConfirm: () =>
        void mutate(
          () => api.resetSeason(season.id),
          (next) => `${next.season.number}회차를 초기화했습니다.`,
        ),
    });
  };

  return (
    <div className="min-h-dvh pb-28">
      <Header appTitle={status.appTitle} role={status.role} onLogout={() => void points.logout()} />

      <nav className="border-b border-slate-200 bg-white" aria-label="주요 메뉴">
        <div className="mx-auto flex max-w-5xl px-2 sm:px-4">
          {TABS.filter((item) => item.id !== 'manage' || isAdmin).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
              className={`flex min-h-12 flex-1 items-center justify-center gap-2 border-b-3 px-4 text-sm font-semibold transition sm:flex-none sm:px-6 ${
                activeTab === id
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="size-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto flex max-w-5xl flex-col gap-4 p-3 sm:gap-6 sm:p-6">
        {connectionError && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-800 p-3 text-sm text-white">
            <WifiOff className="size-5 shrink-0" aria-hidden />
            <p className="min-w-48 flex-1">{connectionError} 화면의 점수가 최신이 아닐 수 있습니다.</p>
            <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>
              다시 시도
            </button>
          </div>
        )}

        {isAdmin && exposed && (
          <div role="alert" className="flex gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            <ShieldAlert className="size-5 shrink-0" aria-hidden />
            <p className="min-w-0">
              <strong>보안 경고: 데이터베이스 파일을 누구나 내려받을 수 있습니다.</strong> 웹 서버가 .htaccess 를
              적용하지 않고 있습니다. README의 ‘DB 파일 보호’ 항목에 따라 Web Station 백엔드를 Apache로 바꾸거나 접근
              차단 설정을 추가한 뒤, 비밀번호를 변경하세요.
            </p>
          </div>
        )}

        {isAdmin && (defaultPasswords?.admin || defaultPasswords?.member) && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            <p className="min-w-48 flex-1">
              {[defaultPasswords.admin && '관리자', defaultPasswords.member && '멤버'].filter(Boolean).join('·')} 기본
              비밀번호를 사용 중입니다.
            </p>
            {activeTab !== 'manage' && (
              <button type="button" className="btn btn-secondary" onClick={() => setTab('manage')}>
                비밀번호 변경
              </button>
            )}
          </div>
        )}

        {activeTab === 'home' && (
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-5">
            <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:col-span-3">
              <ScoreCard season={season} isAdmin={isAdmin} busy={busy} onNextSeason={askNextSeason} />
              <RulePanel
                rules={status.rules}
                isAdmin={isAdmin}
                busy={busy}
                onApply={(rule) =>
                  void mutate(
                    () => api.apply(rule.id),
                    // 다른 기기에서 규칙이 수정됐을 수 있으므로 서버 기록을 보여 줍니다.
                    (next) => {
                      const log = next.recentLogs[0];
                      return `${log.title} ${formatDelta(log.delta)} 적용 · 현재 ${next.season.currentPoints}점`;
                    },
                  )
                }
                onManage={() => setTab('manage')}
              />
            </div>
            <div className="min-w-0 lg:col-span-2">
              <RecentLogs
                logs={status.recentLogs}
                undoableId={isAdmin ? (undoableLog?.id ?? null) : null}
                busy={busy}
                onUndo={askUndo}
                onShowAll={() => setTab('history')}
              />
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <HistoryView
            seasons={status.seasons}
            role={status.role}
            revision={status.revision}
            onUnauthorized={points.expireSession}
          />
        )}

        {activeTab === 'manage' && (
          <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-5">
            <div className="min-w-0 lg:col-span-3">
              <RuleManager rules={status.rules} busy={busy} mutate={mutate} confirm={setConfirmation} />
            </div>
            <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:col-span-2">
              <TitleSettings appTitle={status.appTitle} busy={busy} mutate={mutate} />
              <GoalSettings season={season} busy={busy} mutate={mutate} />
              <PasswordSettings busy={busy} mutate={mutate} />
              <SeasonSettings season={season} busy={busy} onReset={askResetSeason} />
            </div>
          </div>
        )}
      </main>

      <ConfirmDialog confirmation={confirmation} onClose={closeConfirmation} />
      <ToastMessage toast={points.toast} onDismiss={points.dismissToast} />
    </div>
  );
}
