import { create } from "zustand";

const STORAGE_KEY = "motion-jwt-token";

interface AuthState {
  token: string | null;
  isAuthenticated: boolean;
  login: (token: string) => void;
  logout: () => void;
}

function readToken(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>((set) => {
  const token = readToken();

  return {
    token,
    isAuthenticated: Boolean(token),
    login: (token) => {
      try {
        localStorage.setItem(STORAGE_KEY, token);
      } catch {
        // Keep the in-memory session available when storage is blocked.
      }
      set({ token, isAuthenticated: true });
    },
    logout: () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Keep the in-memory session cleared when storage is blocked.
      }
      set({ token: null, isAuthenticated: false });
    },
  };
});
