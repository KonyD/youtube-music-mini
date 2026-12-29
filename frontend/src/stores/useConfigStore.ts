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
  updateConfig: (patch: Partial<Config>, opts?: { debounce?: boolean }) => void;
  setTheme: (theme: Theme) => void;
  cycleTheme: () => void;
  syncSystemTheme: () => void;
  setBluryBackground: (enabled: boolean) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function flushSave(cfg: Config) {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  void SaveConfig(cfg).catch((err) => console.error("SaveConfig failed:", err));
}

function scheduleSave(getConfig: () => Config, delayMs = 200) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void SaveConfig(getConfig()).catch((err) =>
      console.error("SaveConfig failed:", err),
    );
  }, delayMs);
}

export const useConfigStore = create<ConfigState>((set, get) => ({
  config: { theme: "system", bluryBackground: true, volume: 1, muted: false },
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

  updateConfig: (patch, opts) => {
    const next: Config = { ...get().config, ...patch };
    set({ config: next });
    if (opts?.debounce) {
      scheduleSave(() => get().config);
    } else {
      flushSave(next);
    }
  },

  setTheme: (theme) => {
    applyTheme(theme);
    get().updateConfig({ theme });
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

  setBluryBackground: (enabled) => {
    get().updateConfig({ bluryBackground: enabled });
  },
}));
