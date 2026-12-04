import React, { createContext, useCallback, useContext, useState } from 'react';
import type { InstitutionSettings, SafeUser, Student, Teacher } from '../types/edumanage';

interface AuthState {
  token: string | null;
  user: SafeUser | null;
  student: Student | null;
  teacher: Teacher | null;
  settings: InstitutionSettings | null;
}

interface AuthContextValue extends AuthState {
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<SafeUser>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    role: 'STUDENT' | 'TEACHER';
    departmentId?: string;
    classId?: string;
  }) => Promise<SafeUser>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    token: null,
    user: null,
    student: null,
    teacher: null,
    settings: null,
  });

  const apiFetchWithToken = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}, overrideToken?: string | null): Promise<T> => {
      const activeToken = overrideToken !== undefined ? overrideToken : state.token;
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      const res = await fetch(url, { ...options, headers });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Server returned an unexpected response (${res.status})`);
      }
      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object') {
        throw new Error(`Invalid response from server (${res.status})`);
      }
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [state.token]
  );

  const loadMe = useCallback(
    async (tok: string) => {
      const data = await apiFetchWithToken<{
        user: SafeUser;
        student: Student | null;
        teacher: Teacher | null;
        settings: InstitutionSettings;
      }>('/api/auth/me', {}, tok);
      if (!data?.user) {
        throw new Error('Unable to load user profile');
      }
      setState({
        token: tok,
        user: data.user,
        student: data.student,
        teacher: data.teacher,
        settings: data.settings,
      });
      return data.user;
    },
    [apiFetchWithToken]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiFetchWithToken<{ token: string; user: SafeUser }>(
        '/api/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
        null
      );
      if (!res?.token || !res?.user) {
        throw new Error('Authentication failed: invalid server response');
      }
      await loadMe(res.token);
      return res.user;
    },
    [apiFetchWithToken, loadMe]
  );

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      role: 'STUDENT' | 'TEACHER';
      departmentId?: string;
      classId?: string;
    }) => {
      const res = await apiFetchWithToken<{ token: string; user: SafeUser }>(
        '/api/auth/register',
        { method: 'POST', body: JSON.stringify(payload) },
        null
      );
      await loadMe(res.token);
      return res.user;
    },
    [apiFetchWithToken, loadMe]
  );

  const logout = useCallback(() => {
    setState({
      token: null,
      user: null,
      student: null,
      teacher: null,
      settings: null,
    });
  }, []);

  const refreshMe = useCallback(async () => {
    if (!state.token) return;
    await loadMe(state.token);
  }, [state.token, loadMe]);

  const apiFetch = useCallback(
    <T = unknown>(url: string, options: RequestInit = {}) => apiFetchWithToken<T>(url, options),
    [apiFetchWithToken]
  );

  return (
    <AuthContext.Provider
      value={{
        ...state,
        isAuthenticated: Boolean(state.token && state.user),
        login,
        register,
        logout,
        refreshMe,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
