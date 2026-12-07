"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Role } from "@shared/types";
import { api } from "./api";

export interface Me {
  id: string;
  name: string;
  email: string;
  role: Role;
  title?: string;
  organization: { id: string; name: string; slug: string; currency: string } | null;
  permissions: string[];
}

export interface RegisterInput {
  organizationId: string;
  name: string;
  email: string;
  password: string;
}

interface AuthState {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Me>;
  register: (input: RegisterInput) => Promise<Me>;
  logout: () => Promise<void>;
  can: (permission: string) => boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setUser(await api.get<Me>("/auth/me"));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const result = await api.post<{ user: Me }>("/auth/login", { email, password });
    setUser(result.user);
    return result.user;
  };

  const register = async (input: RegisterInput) => {
    const result = await api.post<{ user: Me }>("/auth/register", input);
    setUser(result.user);
    return result.user;
  };

  const logout = async () => {
    await api.post("/auth/logout");
    setUser(null);
    window.location.href = "/login";
  };

  const can = (permission: string) => Boolean(user?.permissions.includes(permission));

  return <AuthContext.Provider value={{ user, loading, login, register, logout, can, refresh }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
