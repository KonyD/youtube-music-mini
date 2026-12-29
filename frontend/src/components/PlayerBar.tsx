import { VscMute, VscUnmute } from "react-icons/vsc";
import type { BufferedRange, PlayableTrack } from "../types";
import { formatTime } from "../utils/format";
import { BiPause, BiPlay } from "react-icons/bi";
import { type MouseEvent, useRef, useState } from "react";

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
  bufferedRanges: BufferedRange[];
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
  bufferedRanges,
}: PlayerBarProps) {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPct =
    safeDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100))
      : 0;
  const [hoverTime, setHoverTime] = useState(0);
  const [hoverX, setHoverX] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!barRef.current || !track || safeDuration <= 0) return;
    const rect = barRef.current.getBoundingClientRect();

    const pos = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const percentage = pos / rect.width;

    setHoverX(pos);
    setHoverTime(percentage * safeDuration);
  };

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

          <div
            ref={barRef}
            onMouseEnter={handleMouseMove}
            onMouseMove={handleMouseMove}
            className="group relative flex h-4 min-w-0 flex-1 items-center"
          >
            <div
              style={{ left: `${hoverX}px` }}
              className="pointer-events-none absolute -top-8 -translate-x-1/2 rounded bg-zinc-900 px-2 py-0.5 text-xs font-medium text-white opacity-0 shadow transition-opacity duration-150 group-hover:opacity-100"
            >
              {formatTime(hoverTime)}
            </div>

            {/* Base rail + buffered segments + played progress */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-line-strong"
            >
              {safeDuration > 0 &&
                bufferedRanges.map((range, i) => {
                  const startPct = Math.min(
                    100,
                    Math.max(0, (range.start / safeDuration) * 100),
                  );
                  const endPct = Math.min(
                    100,
                    Math.max(startPct, (range.end / safeDuration) * 100),
                  );
                  const widthPct = endPct - startPct;
                  if (widthPct <= 0) return null;

                  return (
                    <span
                      key={i}
                      className="absolute inset-y-0 rounded-full bg-fg-subtle/50"
                      style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                    />
                  );
                })}

              <span
                className="absolute inset-y-0 left-0 rounded-full bg-primary"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Native interactive range input with transparent track */}
            <input
              type="range"
              min={0}
              max={safeDuration || 100}
              step={0.1}
              value={safeDuration > 0 ? Math.min(currentTime, safeDuration) : 0}
              disabled={!track}
              aria-label="Seek position"
              onPointerDown={onSeekStart}
              onChange={(e) => onSeekPreview(Number(e.target.value))}
              onKeyUp={(e) => onSeekCommit(Number(e.currentTarget.value))}
              className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent focus:outline-none disabled:cursor-default [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary disabled:[&::-moz-range-thumb]:opacity-0 [&::-moz-range-track]:h-1 [&::-moz-range-track]:bg-transparent [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:transition-transform hover:[&::-webkit-slider-thumb]:scale-125 focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-primary/40 disabled:[&::-webkit-slider-thumb]:opacity-0"
            />
          </div>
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
