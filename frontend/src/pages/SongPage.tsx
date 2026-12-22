import { useNavigate, useParams } from "react-router-dom";
import type {
  DownloadProgress,
  LocalTrack,
  Track,
} from "../../bindings/yt-music-mini/models";
import { extractVideoId, type PlayableTrack } from "../types";
import { formatTime } from "../utils/format";
import { BiPause, BiPlay } from "react-icons/bi";
import { IoArrowBackOutline } from "react-icons/io5";

interface SongPageProps {
  currentTrack: PlayableTrack | null;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  downloads: Record<string, DownloadProgress>;
  localById: Map<string, LocalTrack>;
  library: LocalTrack[];
  results: Track[];
  disabled: boolean;
  onPlayTrack: (track: PlayableTrack) => void;
  onTogglePlay: () => void;
  onDownload: (videoId: string) => void;
}

export function SongPage({
  currentTrack,
  isPlaying,
  isBuffering,
  playbackError,
  downloads,
  localById,
  library,
  results,
  disabled,
  onPlayTrack,
  onTogglePlay,
  onDownload,
}: SongPageProps) {
  const { videoId, fileName } = useParams();
  const navigate = useNavigate();

  const routeLocal = fileName
    ? library.find((item) => item.name === fileName)
    : undefined;
  const savedLocal = videoId ? localById.get(videoId) : routeLocal;
  const searchMatch = videoId
    ? results.find((r) => r.id === videoId)
    : undefined;

  const isCurrent = videoId
    ? currentTrack?.id === videoId
    : savedLocal
      ? currentTrack?.url === savedLocal.url
      : false;

  const displayTrack: PlayableTrack | null = isCurrent
    ? currentTrack
    : videoId
      ? {
          id: videoId,
          title: searchMatch?.title ?? savedLocal?.title ?? videoId,
          artist: searchMatch?.artist,
          thumbnail:
            searchMatch?.thumbnail ??
            `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          duration: searchMatch?.duration,
          url: savedLocal ? savedLocal.url : `/audio/stream/${videoId}`,
          source: savedLocal ? "local" : "stream",
        }
      : routeLocal
        ? {
            id: extractVideoId(routeLocal.name),
            title: routeLocal.title,
            url: routeLocal.url,
            source: "local",
          }
        : null;

  if (!displayTrack) {
    return (
      <section className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-5">
        <p className="text-sm text-slate-400">Track not found.</p>
        <button
          onClick={() => navigate("/")}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-gray-800 hover:bg-gray-800 hover:text-white"
        >
          ← Back to Search
        </button>
      </section>
    );
  }

  const download = displayTrack.id ? downloads[displayTrack.id] : undefined;
  const isDownloading = download?.status === "downloading";
  const isSaved =
    displayTrack.source === "local" ||
    (displayTrack.id ? localById.has(displayTrack.id) : false) ||
    download?.status === "done";

  const activePlaying = isCurrent && isPlaying;
  const activeBuffering = isCurrent && isBuffering;
  const activeError = isCurrent ? playbackError : null;

  const downloadLabel = isDownloading
    ? `Downloading ${Math.round(download.percent)}%`
    : isSaved
      ? "Saved to Library"
      : download?.status === "error"
        ? "Retry Download"
        : "Download MP3";

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-y-auto p-5">
      <div className="mb-4">
        <button
          onClick={() => navigate("/")}
          className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-gray-800 transition hover:bg-gray-800 hover:text-white"
        >
          <IoArrowBackOutline className="w-5 h-5" />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-6 rounded-2xl bg-gray-900/70 p-8 text-center">
        {displayTrack.thumbnail ? (
          <img
            src={displayTrack.thumbnail}
            alt=""
            className="h-56 w-56 rounded-2xl object-cover shadow-lg ring-1 ring-gray-800"
          />
        ) : (
          <div className="flex h-56 w-56 items-center justify-center rounded-2xl bg-gray-800 text-sm text-slate-400">
            Local Track
          </div>
        )}

        <div className="w-full min-w-0 space-y-1">
          <h1 className="truncate text-2xl font-semibold text-white">
            {displayTrack.title}
          </h1>
          <p className="truncate text-sm text-slate-400">
            {displayTrack.artist ||
              (displayTrack.source === "local" ? "Saved locally" : "")}
            {displayTrack.duration
              ? ` · ${formatTime(displayTrack.duration)}`
              : ""}
          </p>
          <p className="text-xs text-slate-500">
            {activeError
              ? activeError
              : activeBuffering
                ? "Buffering stream..."
                : !isCurrent
                  ? displayTrack.source === "local"
                    ? "Saved locally — ready to play"
                    : "Ready to stream"
                  : displayTrack.source === "stream"
                    ? "Streaming"
                    : "Playing from disk"}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => {
              if (isCurrent) onTogglePlay();
              else onPlayTrack(displayTrack);
            }}
            className="flex rounded-xl bg-gray-800 w-10 h-10 items-center justify-center text-sm font-medium text-white transition hover:bg-gray-700"
          >
            {activeBuffering ? (
              "Loading..."
            ) : activePlaying ? (
              <BiPause className="w-7 h-7" />
            ) : (
              <BiPlay className="w-7 h-7" />
            )}
          </button>

          {displayTrack.id && (
            <button
              onClick={() => onDownload(displayTrack.id!)}
              disabled={disabled || isDownloading || isSaved}
              className="rounded-xl bg-rose-900 px-6 h-10 text-sm font-medium text-white transition hover:bg-rose-800 disabled:opacity-60"
            >
              {downloadLabel}
            </button>
          )}
        </div>

        {isDownloading && (
          <div className="h-1.5 w-64 overflow-hidden rounded-full bg-gray-800">
            <div
              className="h-full bg-rose-700 transition-all"
              style={{
                width: `${Math.max(0, Math.min(100, download.percent))}%`,
              }}
            />
          </div>
        )}

        {download?.status === "error" && download.error && (
          <p className="max-w-md rounded-lg bg-red-950/60 px-3 py-2 text-xs text-red-300">
            {download.error}
          </p>
        )}
      </div>
    </section>
  );
}
