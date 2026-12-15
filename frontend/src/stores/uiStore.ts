import { create } from "zustand";

export type CurrencyCode = "USD" | "INR";

interface UIState {
  sidebarCollapsed: boolean;
  currency: CurrencyCode;
  toggleSidebar: () => void;
  setCurrency: (currency: CurrencyCode) => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarCollapsed: false,
  currency: "USD",
  toggleSidebar: () =>
    set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setCurrency: (currency) => set({ currency }),
}));
