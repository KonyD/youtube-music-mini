import type {
  DownloadProgress,
  Track,
} from "../../bindings/yt-music-mini/models";
import { formatTime } from "../utils/format";

interface SearchResultsProps {
  results: Track[];
  downloads: Record<string, DownloadProgress>;
  savedIds: Set<string>;
  currentTrackId: string | null;
  disabled: boolean;
  error: string | null;
  onSelect: (track: Track) => void;
  onDownload: (videoId: string) => void;
}

export function SearchResults({
  results,
  downloads,
  savedIds,
  currentTrackId,
  disabled,
  error,
  onSelect,
  onDownload,
}: SearchResultsProps) {
  return (
    <section className="flex min-h-0 flex-col rounded-2xl bg-panel ring-1 ring-line p-4 md:col-span-2">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-fg-muted">
        Search Results
      </h2>

      {error && (
        <p className="mb-3 rounded-lg bg-danger-bg px-3 py-2 text-xs text-danger-fg">
          {error}
        </p>
      )}

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {results.map((track) => {
          const dl = downloads[track.id];
          const isSaved = savedIds.has(track.id) || dl?.status === "done";
          const isCurrent = currentTrackId === track.id;
          const label =
            dl?.status === "downloading"
              ? `${Math.round(dl.percent)}%`
              : isSaved
                ? "Saved"
                : dl?.status === "error"
                  ? "Retry"
                  : "Download";

          return (
            <div
              key={track.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(track)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(track);
                }
              }}
              className={`flex cursor-pointer items-center gap-3 rounded-xl p-2.5 mt-2 mx-2 ring-1 transition ${
                isCurrent
                  ? "bg-elevated ring-primary/80"
                  : "bg-surface ring-line hover:bg-hover"
              }`}
            >
              <img
                src={track.thumbnail}
                alt=""
                className="h-11 w-11 shrink-0 rounded-lg object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-fg font-medium">
                  {track.title}
                </p>
                <p className="truncate text-xs text-fg-muted">
                  {track.artist} · {formatTime(track.duration)}
                </p>
                {dl?.status === "error" && dl.error && (
                  <p className="truncate text-xs text-danger">{dl.error}</p>
                )}
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload(track.id);
                }}
                disabled={disabled || dl?.status === "downloading" || isSaved}
                className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-60"
              >
                {label}
              </button>
            </div>
          );
        })}

        {!results.length && !error && (
          <p className="py-12 text-center text-sm text-fg-subtle">
            Search for a track to stream or download into your local library.
          </p>
        )}
      </div>
    </section>
  );
}
