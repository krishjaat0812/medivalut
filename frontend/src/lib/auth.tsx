"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authApi, clearSession, getStoredUser, getToken, setSession } from "./api";
import type { Role, User } from "./types";

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: Role;
  extra?: Record<string, string>;
}

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const token = getToken();
    if (!token) {
      setReady(true);
      return;
    }
    const cached = getStoredUser();
    if (cached) setUser(cached);
    authApi
      .me()
      .then((me) => {
        if (!active) return;
        setUser(me);
        if (token) setSession(token, me);
      })
      .catch(() => {
        if (!active) return;
        clearSession();
        setUser(null);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    const onUnauthorized = () => setUser(null);
    window.addEventListener("mv:unauthorized", onUnauthorized);
    return () => {
      active = false;
      window.removeEventListener("mv:unauthorized", onUnauthorized);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login(email, password);
    if (!res.access_token) throw new Error("The backend did not return an access token.");
    setSession(res.access_token, res.user);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const res = await authApi.register(input);
    if (!res.access_token) {
      // Some backends register without issuing a token; sign in right after.
      return login(input.email, input.password);
    }
    setSession(res.access_token, res.user);
    setUser(res.user);
    return res.user;
  }, [login]);

  const logout = useCallback(() => {
    clearSession();
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
      const token = getToken();
      if (token) setSession(token, me);
    } catch {
      /* keep current state; 401 handler clears it */
    }
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, register, logout, refresh }),
    [user, ready, login, register, logout, refresh]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
