import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { DEFAULT_APP_TITLE } from '../lib/appTitle';
import type { Status } from '../lib/types';

const POLL_INTERVAL = 15_000;

export interface Toast {
  id: number;
  tone: 'success' | 'error';
  message: string;
}

export type Mutate = (action: () => Promise<Status>, successMessage: (next: Status) => string) => Promise<boolean>;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.');

export function usePoints() {
  const [auth, setAuth] = useState<'checking' | 'anonymous' | 'signedIn'>('checking');
  const [status, setStatus] = useState<Status | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [busy, setBusy] = useState(false);
  // 로그아웃 후에도 마지막으로 확인한 제목을 유지합니다.
  const [appTitle, setAppTitle] = useState(DEFAULT_APP_TITLE);
  // 로그아웃·재로그인 전에 보낸 요청의 응답을 무시하기 위한 번호
  const epoch = useRef(0);
  const busyRef = useRef(false);
  const signedIn = useRef(false);

  const showToast = useCallback((tone: Toast['tone'], message: string) => {
    setToast({ id: Date.now(), tone, message });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const accept = useCallback((next: Status) => {
    signedIn.current = true;
    // 늦게 도착한 이전 데이터가 최신 화면을 덮어쓰지 않도록 합니다.
    setStatus((previous) => (previous && next.revision < previous.revision ? previous : next));
    setAuth('signedIn');
    setConnectionError(null);
  }, []);

  const clearSession = useCallback((message: string | null) => {
    epoch.current += 1;
    signedIn.current = false;
    setStatus(null);
    setToast(null);
    setNotice(message);
    setConnectionError(null);
    setAuth('anonymous');
  }, []);

  const expireSession = useCallback(
    () => clearSession('로그인이 만료되었습니다. 다시 로그인해 주세요.'),
    [clearSession],
  );

  const refresh = useCallback(async () => {
    const started = epoch.current;
    try {
      const next = await api.status();
      if (started === epoch.current) accept(next);
    } catch (error) {
      if (started !== epoch.current) return;
      if (error instanceof ApiError && error.status === 401) {
        if (signedIn.current) expireSession();
        else setAuth('anonymous');
      } else {
        setConnectionError(messageOf(error));
      }
    }
  }, [accept, expireSession]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const isSignedIn = auth === 'signedIn';

  // 로그인 전(첫 접속·로그아웃)에는 공개 API 로 제목을 가져옵니다.
  useEffect(() => {
    if (isSignedIn) return;
    let cancelled = false;
    api.meta().then(
      (meta) => {
        if (!cancelled) setAppTitle(meta.appTitle);
      },
      () => {
        // 제목을 못 가져와도 로그인은 가능해야 합니다.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [isSignedIn]);

  useEffect(() => {
    if (status) setAppTitle(status.appTitle);
  }, [status]);

  // 다른 기기에서 바뀐 점수를 반영합니다.
  useEffect(() => {
    if (auth !== 'signedIn') return;
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(refreshIfVisible, POLL_INTERVAL);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [auth, refresh]);

  const login = useCallback(
    async (password: string) => {
      await api.login(password);
      epoch.current += 1;
      const next = await api.status();
      setNotice(null);
      accept(next);
    },
    [accept],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
      clearSession(null);
    } catch (error) {
      // 쿠키가 남아 있으므로 로그아웃된 것처럼 보이지 않게 합니다.
      showToast('error', messageOf(error));
    }
  }, [clearSession, showToast]);

  const mutate: Mutate = useCallback(
    async (action, successMessage) => {
      if (busyRef.current) return false; // 연타로 인한 중복 적용 방지
      busyRef.current = true;
      setBusy(true);
      const started = epoch.current;
      try {
        const next = await action();
        if (started !== epoch.current) return false;
        accept(next);
        showToast('success', successMessage(next));
        return true;
      } catch (error) {
        if (started !== epoch.current) return false;
        if (error instanceof ApiError && error.status === 401) {
          expireSession();
        } else {
          showToast('error', messageOf(error));
          void refresh();
        }
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [accept, expireSession, refresh, showToast],
  );

  return {
    appTitle,
    auth,
    status,
    busy,
    notice,
    toast,
    connectionError,
    login,
    logout,
    mutate,
    refresh,
    dismissToast,
    expireSession,
  };
}
