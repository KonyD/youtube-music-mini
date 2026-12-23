import { create } from "zustand";
import {
  GetConfig,
  SaveConfig,
} from "../../bindings/yt-music-mini/musicservice";
import type { Config } from "../../bindings/yt-music-mini/models";

export type Theme = "light" | "dark" | "system";

const toTheme = (v: string): Theme =>
  v === "light" || v === "dark" || v === "system" ? v : "system";

function applyTheme(theme: Theme) {
  const isDark =
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", isDark);
}

interface ConfigState {
  config: Config;
  loaded: boolean;
  loadConfig: () => Promise<void>;
  setTheme: (theme: Theme) => void;
  cycleTheme: () => void;
  syncSystemTheme: () => void;
}

export const useConfigStore = create<ConfigState>((set, get) => ({
  config: { theme: "system" },
  loaded: false,
  loadConfig: async () => {
    try {
      const cfg = await GetConfig();
      applyTheme(toTheme(cfg.theme));
      set({ config: cfg, loaded: true });
    } catch (err) {
      console.error("GetConfig failed:", err);
      applyTheme("system");
      set({ loaded: true });
    }
  },

  setTheme: (theme) => {
    const next: Config = { ...get().config, theme };
    applyTheme(theme);
    set({ config: next });
    void SaveConfig(next).catch((err) =>
      console.error("SaveConfig failed:", err),
    );
  },

  cycleTheme: () => {
    const cur = toTheme(get().config.theme);
    get().setTheme(
      cur === "system" ? "light" : cur === "light" ? "dark" : "system",
    );
  },

  syncSystemTheme: () => {
    if (get().config.theme === "system") applyTheme("system");
  },
}));
