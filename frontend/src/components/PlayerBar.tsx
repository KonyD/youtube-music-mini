import { VscMute, VscUnmute } from "react-icons/vsc";
import type { PlayableTrack } from "../types";
import { formatTime } from "../utils/format";
import { BiPause, BiPlay } from "react-icons/bi";

interface PlayerBarProps {
  track: PlayableTrack | null;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  onOpenSongPage: () => void;
  onTogglePlay: () => void;
  onSeekStart: () => void;
  onSeekPreview: (val: number) => void;
  onSeekCommit: (val: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
}

export function PlayerBar({
  track,
  isPlaying,
  isBuffering,
  playbackError,
  currentTime,
  duration,
  volume,
  muted,
  onOpenSongPage,
  onTogglePlay,
  onSeekStart,
  onSeekPreview,
  onSeekCommit,
  onVolumeChange,
  onToggleMute,
}: PlayerBarProps) {
  return (
    <footer className="flex items-center gap-4 border-t border-line bg-surface px-5 py-3">
      <button
        onClick={onTogglePlay}
        disabled={!track}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-semibold text-primary-fg transition hover:bg-primary-hover disabled:opacity-40"
      >
        {isBuffering ? (
          "..."
        ) : isPlaying ? (
          <BiPause className="w-7 h-7" />
        ) : (
          <BiPlay className="w-7 h-7" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <button
          onClick={onOpenSongPage}
          disabled={!track}
          className="flex min-w-0 items-center gap-2 text-left disabled:cursor-default"
        >
          {track?.thumbnail && (
            <img
              src={track.thumbnail}
              alt=""
              className="h-5 w-5 shrink-0 rounded object-cover"
            />
          )}
          <span className="truncate text-xs text-fg-secondary hover:text-fg">
            {track?.title ?? "Nothing playing"}
          </span>
          {playbackError ? (
            <span className="shrink-0 text-xs text-danger">
              · {playbackError}
            </span>
          ) : isBuffering ? (
            <span className="shrink-0 text-xs text-fg-subtle">· Buffering</span>
          ) : null}
        </button>

        <div className="flex items-center gap-3">
          <span className="w-9 text-left text-xs tabular-nums text-fg-muted">
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            disabled={!track}
            onPointerDown={onSeekStart}
            onChange={(e) => onSeekPreview(Number(e.target.value))}
            onKeyUp={(e) => onSeekCommit(Number(e.currentTarget.value))}
            className="min-w-0 flex-1 cursor-pointer accent-primary"
          />
          <span className="w-9 text-xs text-right tabular-nums text-fg-muted">
            {formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Hover vertical volume popup */}
      <div className="group relative flex shrink-0 items-center">
        <div className="pointer-events-none invisible absolute bottom-full right-0 mb-2 flex justify-center rounded-xl border border-line-strong bg-elevated p-2 opacity-0 transition group-hover:pointer-events-auto group-hover:visible group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:visible group-focus-within:opacity-100 after:absolute after:left-0 after:right-0 after:top-full after:h-2">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="h-24 w-4 cursor-pointer accent-primary [direction:rtl] [writing-mode:vertical-lr]"
          />
        </div>
        <button
          onClick={onToggleMute}
          className="w-10 h-10 rounded-lg border border-line-strong bg-elevated px-2 py-2 text-xs text-fg-secondary hover:border-primary"
        >
          {muted ? (
            <VscMute className="w-5 h-5" />
          ) : (
            <VscUnmute className="w-5 h-5" />
          )}
        </button>
      </div>
    </footer>
  );
}
