import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User } from "@/types/api";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: User | null;
  selectedProjectId: string | null;
  setSession: (tokens: {
    accessToken: string;
    refreshToken: string;
    user: User;
  }) => void;
  setUser: (user: User) => void;
  setSelectedProjectId: (projectId: string | null) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      selectedProjectId: null,
      setSession: ({ accessToken, refreshToken, user }) =>
        set({ accessToken, refreshToken, user }),
      setUser: (user) => set({ user }),
      setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),
      clearSession: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          selectedProjectId: null,
        }),
    }),
    {
      name: "agentxray-auth",
    },
  ),
);
