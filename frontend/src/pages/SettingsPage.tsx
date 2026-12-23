import { useNavigate } from "react-router-dom";
import {
  MdArrowBack,
  MdBrightnessAuto,
  MdDarkMode,
  MdLightMode,
} from "react-icons/md";
import { type Theme, useConfigStore } from "../stores/useConfigStore";
import { OpenDownloadsFolder } from "../../bindings/yt-music-mini/musicservice";

const THEME_OPTIONS: {
  value: Theme;
  label: string;
  icon: typeof MdDarkMode;
}[] = [
  { value: "system", label: "System", icon: MdBrightnessAuto },
  { value: "light", label: "Light", icon: MdLightMode },
  { value: "dark", label: "Dark", icon: MdDarkMode },
];

export function SettingsPage() {
  const navigate = useNavigate();
  const theme = useConfigStore((s) => s.config.theme);
  const blurBackground = useConfigStore((s) => s.config.bluryBackground);
  const setTheme = useConfigStore((s) => s.setTheme);
  const setBlurBackground = useConfigStore((s) => s.setBluryBackground);

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-surface text-fg-secondary ring-1 ring-line transition hover:bg-hover hover:text-fg"
          >
            <MdArrowBack className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-semibold text-fg">Settings</h1>
        </div>

        <section className="flex flex-col divide-y divide-line rounded-2xl bg-panel ring-1 ring-line">
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-medium text-fg">Theme</h2>
              <p className="text-xs text-fg-muted">
                Choose light, dark, or follow your system preference.
              </p>
            </div>

            <div className="inline-flex rounded-xl bg-surface p-1 ring-1 ring-line">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
                const active = theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTheme(value)}
                    aria-pressed={active}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      active
                        ? "bg-primary text-primary-fg"
                        : "text-fg-secondary hover:bg-hover hover:text-fg"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 p-5">
            <div>
              <h2 className="text-sm font-medium text-fg">
                Blurred thumbnail background
              </h2>
              <p className="text-xs text-fg-muted">
                Show a soft blurred version of the track cover behind the music
                page.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={blurBackground}
              aria-label="Toggle blurred thumbnail background"
              onClick={() => setBlurBackground(!blurBackground)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                blurBackground
                  ? "bg-primary"
                  : "bg-surface ring-1 ring-line-strong"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full shadow-sm transition-transform ${
                  blurBackground
                    ? "translate-x-6 bg-primary-fg"
                    : "translate-x-1 bg-fg-muted"
                }`}
              />
            </button>
          </div>

          <div
            className="flex items-center justify-between gap-4 p-5 cursor-pointer hover:bg-hover rounded-b-2xl"
            onClick={() => {
              void OpenDownloadsFolder().catch((err) =>
                console.error("OpenDownloadsFolder failed:", err),
              );
            }}
          >
            <div>
              <h2 className="text-sm font-medium text-fg">
                Open tracks folder
              </h2>
              <p className="text-xs text-fg-muted">
                Open the folder where all downloaded tracks are stored in a file
                manager.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
