import type { DepsState } from "../../bindings/yt-music-mini/models";

interface DepsBannerProps {
  deps: DepsState | null;
  onRetry: () => void;
}

export function DepsBanner({ deps, onRetry }: DepsBannerProps) {
  if (!deps || deps.ready || !deps.stage) return null;

  return (
    <div className="flex items-center gap-3 border-b border-line bg-surface px-5 py-2.5 text-xs text-fg-secondary">
      <span className="min-w-0 flex-1 truncate">
        {deps.message}
        {deps.error ? ` - ${deps.error}` : ""}
      </span>

      {deps.stage === "downloading" && deps.percent >= 0 && (
        <div className="h-1.5 w-32 shrink-0 overflow-hidden rounded-full bg-line">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${deps.percent}%` }}
          />
        </div>
      )}

      {deps.stage === "error" && (
        <button
          onClick={onRetry}
          className="shrink-0 rounded-lg bg-primary px-3 py-1 font-medium text-primary-fg hover:bg-primary-hover"
        >
          Retry
        </button>
      )}
    </div>
  );
}
