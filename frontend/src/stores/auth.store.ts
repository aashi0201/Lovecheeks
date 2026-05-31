import { create } from 'zustand';
import { api } from '@/lib/api';

interface User {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  statusMood: string;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;

  // Actions
  register: (data: {
    email: string;
    username: string;
    password: string;
    displayName?: string;
  }) => Promise<void>;
  login: (data: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
  clearError: () => void;
  initializeFromStorage: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  tokens: null,
  isLoading: false,
  isAuthenticated: false,
  error: null,

  register: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.post<{ user: User; tokens: AuthTokens }>(
        '/auth/register',
        data,
      );
      api.setAccessToken(response.tokens.accessToken);

      // Persist to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('cuple_tokens', JSON.stringify(response.tokens));
        localStorage.setItem('cuple_user', JSON.stringify(response.user));
      }

      set({
        user: response.user,
        tokens: response.tokens,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.message || 'Registration failed',
      });
      throw error;
    }
  },

  login: async (data) => {
    set({ isLoading: true, error: null });
    try {
      const response = await api.post<{ user: User; tokens: AuthTokens }>(
        '/auth/login',
        data,
      );
      api.setAccessToken(response.tokens.accessToken);

      if (typeof window !== 'undefined') {
        localStorage.setItem('cuple_tokens', JSON.stringify(response.tokens));
        localStorage.setItem('cuple_user', JSON.stringify(response.user));
      }

      set({
        user: response.user,
        tokens: response.tokens,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        error: error.message || 'Login failed',
      });
      throw error;
    }
  },

  logout: async () => {
    const { tokens } = get();
    try {
      if (tokens?.refreshToken) {
        await api.post('/auth/logout', { refreshToken: tokens.refreshToken });
      }
    } catch {
      // Logout anyway even if API fails
    }

    api.setAccessToken(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('cuple_tokens');
      localStorage.removeItem('cuple_user');
    }

    set({
      user: null,
      tokens: null,
      isAuthenticated: false,
    });
  },

  refreshToken: async () => {
    const { tokens } = get();
    if (!tokens?.refreshToken) return;

    try {
      const newTokens = await api.post<AuthTokens>('/auth/refresh', {
        refreshToken: tokens.refreshToken,
      });
      api.setAccessToken(newTokens.accessToken);

      if (typeof window !== 'undefined') {
        localStorage.setItem('cuple_tokens', JSON.stringify(newTokens));
      }

      set({ tokens: newTokens });
    } catch {
      // Refresh failed — force logout
      get().logout();
    }
  },

  clearError: () => set({ error: null }),

  initializeFromStorage: () => {
    if (typeof window === 'undefined') return;

    const tokensJson = localStorage.getItem('cuple_tokens');
    const userJson = localStorage.getItem('cuple_user');

    if (tokensJson && userJson) {
      try {
        const tokens = JSON.parse(tokensJson);
        const user = JSON.parse(userJson);
        api.setAccessToken(tokens.accessToken);
        set({ tokens, user, isAuthenticated: true });
      } catch {
        localStorage.removeItem('cuple_tokens');
        localStorage.removeItem('cuple_user');
      }
    }
  },
}));
