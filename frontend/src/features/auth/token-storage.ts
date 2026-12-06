import { AuthResponse, User } from "./types";

export const AUTH_CHANGE_EVENT = "flexspace:auth-changed";

const ACCESS_TOKEN_KEY = "flexspace_token";
const REFRESH_TOKEN_KEY = "flexspace_refresh_token";
const REFRESH_TOKEN_EXPIRES_KEY = "flexspace_refresh_token_expires";
const USER_KEY = "flexspace_user";

function getJwtExpiryMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;

    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };

    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

function setCookie(name: string, value: string, days = 7) {
  if (typeof document === "undefined") return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; expires=${expires}; SameSite=Lax`;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const cookies = document.cookie.split("; ");
  for (const cookie of cookies) {
    const [key, val] = cookie.split("=");
    if (key === name) {
      return decodeURIComponent(val || "");
    }
  }
  return null;
}

function deleteCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
}

export const tokenStorage = {
  setAuthSession: (auth: AuthResponse) => {
    if (typeof window === "undefined") return;

    localStorage.setItem(ACCESS_TOKEN_KEY, auth.accessToken);
    localStorage.setItem(REFRESH_TOKEN_KEY, auth.refreshToken);
    if (auth.refreshTokenExpiresUtc) {
      localStorage.setItem(REFRESH_TOKEN_EXPIRES_KEY, auth.refreshTokenExpiresUtc);
    }

    const user: User = {
      id: auth.userId,
      fullName: auth.fullName,
      email: auth.email,
      role: auth.role,
    };
    localStorage.setItem(USER_KEY, JSON.stringify(user));

    // Next.js Middleware ve SSR erişimi için çerezlere de yazıyoruz
    setCookie(ACCESS_TOKEN_KEY, auth.accessToken, 7);
    setCookie(REFRESH_TOKEN_KEY, auth.refreshToken, 7);
    if (auth.refreshTokenExpiresUtc) {
      setCookie(REFRESH_TOKEN_EXPIRES_KEY, auth.refreshTokenExpiresUtc, 7);
    }
    setCookie(USER_KEY, JSON.stringify(user), 7);

    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  },

  getAccessToken: (): string | null => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(ACCESS_TOKEN_KEY) || getCookie(ACCESS_TOKEN_KEY);
  },

  getAccessTokenExpiryMs: (): number | null => {
    const token = tokenStorage.getAccessToken();
    if (!token) return null;
    return getJwtExpiryMs(token);
  },

  isAccessTokenValid: (): boolean => {
    const expiryMs = tokenStorage.getAccessTokenExpiryMs();
    return expiryMs !== null && Date.now() < expiryMs;
  },

  getRefreshToken: (): string | null => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(REFRESH_TOKEN_KEY) || getCookie(REFRESH_TOKEN_KEY);
  },

  getRefreshTokenExpiresUtc: (): string | null => {
    if (typeof window === "undefined") return null;
    return (
      localStorage.getItem(REFRESH_TOKEN_EXPIRES_KEY) ||
      getCookie(REFRESH_TOKEN_EXPIRES_KEY)
    );
  },

  isRefreshTokenExpired: (): boolean => {
    const refreshToken = tokenStorage.getRefreshToken();
    if (!refreshToken) return true;

    const expiresUtc = tokenStorage.getRefreshTokenExpiresUtc();
    if (!expiresUtc) return false;

    const parsed = Date.parse(expiresUtc);
    return Number.isNaN(parsed) || Date.now() >= parsed;
  },

  getUser: (): User | null => {
    if (typeof window === "undefined") return null;
    const userStr = localStorage.getItem(USER_KEY) || getCookie(USER_KEY);
    if (!userStr) return null;
    try {
      return JSON.parse(userStr) as User;
    } catch {
      return null;
    }
  },

  clearAuthSession: () => {
    if (typeof window === "undefined") return;
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_EXPIRES_KEY);
    localStorage.removeItem(USER_KEY);

    deleteCookie(ACCESS_TOKEN_KEY);
    deleteCookie(REFRESH_TOKEN_KEY);
    deleteCookie(REFRESH_TOKEN_EXPIRES_KEY);
    deleteCookie(USER_KEY);

    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  },

  isAuthenticated: (): boolean => {
    return tokenStorage.isAccessTokenValid();
  },
};
