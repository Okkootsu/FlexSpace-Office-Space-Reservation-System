"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { User, LoginPayload, RegisterPayload } from "./types";
import { AUTH_CHANGE_EVENT, tokenStorage } from "./token-storage";
import { authApi } from "./api";

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const validateSession = async () => {
      try {
        const storedUser = tokenStorage.getUser();
        if (storedUser && tokenStorage.isAccessTokenValid()) {
          if (!cancelled) {
            setUser(storedUser);
          }
          return;
        }

        const refreshToken = tokenStorage.getRefreshToken();
        if (refreshToken && !tokenStorage.isRefreshTokenExpired()) {
          try {
            const authData = await authApi.refreshToken(refreshToken);
            if (!cancelled) {
              setUser({
                id: authData.userId,
                fullName: authData.fullName,
                email: authData.email,
                role: authData.role,
              });
            }
            return;
          } catch {
            tokenStorage.clearAuthSession();
            if (!cancelled) {
              setUser(null);
            }
            return;
          }
        }

        if (storedUser || tokenStorage.getAccessToken() || refreshToken) {
          tokenStorage.clearAuthSession();
        }
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    const syncFromStorage = () => {
      if (tokenStorage.isAccessTokenValid()) {
        setUser(tokenStorage.getUser());
      } else {
        setUser(null);
      }
    };

    void validateSession();

    window.addEventListener(AUTH_CHANGE_EVENT, syncFromStorage);
    window.addEventListener("storage", syncFromStorage);

    return () => {
      cancelled = true;
      window.removeEventListener(AUTH_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    const expiryMs = tokenStorage.getAccessTokenExpiryMs();
    if (expiryMs === null) {
      tokenStorage.clearAuthSession();
      setUser(null);
      return;
    }

    const delay = Math.min(Math.max(expiryMs - Date.now(), 0), 2_147_483_647);

    const timerId = window.setTimeout(async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (refreshToken && !tokenStorage.isRefreshTokenExpired()) {
        try {
          const authData = await authApi.refreshToken(refreshToken);
          setUser({
            id: authData.userId,
            fullName: authData.fullName,
            email: authData.email,
            role: authData.role,
          });
          return;
        } catch {
          // Refresh token geçersizse oturumu temizle
        }
      }

      tokenStorage.clearAuthSession();
      setUser(null);
    }, delay);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [user]);

  const login = async (payload: LoginPayload) => {
    const authData = await authApi.login(payload);
    setUser({
      id: authData.userId,
      fullName: authData.fullName,
      email: authData.email,
      role: authData.role,
    });
  };

  const register = async (payload: RegisterPayload) => {
    const authData = await authApi.register(payload);
    setUser({
      id: authData.userId,
      fullName: authData.fullName,
      email: authData.email,
      role: authData.role,
    });
  };

  const logout = () => {
    authApi.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user && tokenStorage.isAccessTokenValid(),
        isLoading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
