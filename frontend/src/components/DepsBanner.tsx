import type { DepsState } from "../../bindings/yt-music-mini/models";

interface DepsBannerProps {
  deps: DepsState | null;
  onRetry: () => void;
}

export function DepsBanner({ deps, onRetry }: DepsBannerProps) {
  if (!deps || deps.ready || !deps.stage) return null;

  return (
    <div className="flex items-center gap-3 border-b border-gray-800 bg-gray-900 px-5 py-2.5 text-xs text-slate-300">
      <span className="min-w-0 flex-1 truncate">
        {deps.message}
        {deps.error ? ` - ${deps.error}` : ""}
      </span>

      {deps.stage === "downloading" && deps.percent >= 0 && (
        <div className="h-1.5 w-32 shrink-0 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full bg-[#5b7496] transition-all"
            style={{ width: `${deps.percent}%` }}
          />
        </div>
      )}

      {deps.stage === "error" && (
        <button
          onClick={onRetry}
          className="shrink-0 rounded-lg bg-rose-900 px-3 py-1 font-medium text-white hover:bg-rose-800"
        >
          Retry
        </button>
      )}
    </div>
  );
}
