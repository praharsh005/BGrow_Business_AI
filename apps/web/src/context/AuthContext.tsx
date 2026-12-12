import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { api, getToken, setToken } from "../lib/api";
import type { TokenResponse, User } from "../lib/types";

interface RegisterPayload {
  email: string;
  name: string;
  password: string;
  store_name: string;
  city: string;
  state: string;
  area_type: "tier-1" | "tier-2" | "tier-3";
}

interface AuthValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  deleteAccount: (password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      return;
    }
    const me = await api.get<User>("/api/v1/auth/me");
    setUser(me);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (getToken()) {
          const me = await api.get<User>("/api/v1/auth/me");
          if (!cancelled) setUser(me);
        }
      } catch {
        setToken(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const onUnauthorized = () => setUser(null);
    window.addEventListener("bgrow:unauthorized", onUnauthorized);
    return () => {
      cancelled = true;
      window.removeEventListener("bgrow:unauthorized", onUnauthorized);
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await api.post<TokenResponse>("/api/v1/auth/login", { email, password });
    setToken(result.access_token);
    setUser(result.user);
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const result = await api.post<TokenResponse>("/api/v1/auth/register", {
      ...payload,
      seed_demo: true,
    });
    setToken(result.access_token);
    setUser(result.user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async (password: string) => {
    await api.delete<void>("/api/v1/auth/me", { password });
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, deleteAccount, refreshUser }),
    [user, loading, login, register, logout, deleteAccount, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
