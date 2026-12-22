import { Outlet } from "react-router-dom";
import type { DepsState } from "../../bindings/yt-music-mini/models";
import type { useAudioPlayer } from "../hooks/useAudioPlayer";
import { DepsBanner } from "./DepsBanner";
import { SearchBar } from "./SearchBar";
import { PlayerBar } from "./PlayerBar";

interface LayoutProps {
  deps: DepsState | null;
  isReady: boolean;
  onRetryDeps: () => void;
  query: string;
  searching: boolean;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
  player: ReturnType<typeof useAudioPlayer>;
  onOpenSongPage: () => void;
}

export function Layout({
  deps,
  isReady,
  onRetryDeps,
  query,
  searching,
  onQueryChange,
  onSearch,
  player,
  onOpenSongPage,
}: LayoutProps) {
  return (
    <div className="flex h-screen flex-col bg-gray-950 text-slate-100">
      <DepsBanner deps={deps} onRetry={onRetryDeps} />

      <SearchBar
        query={query}
        searching={searching}
        disabled={!isReady}
        onQueryChange={onQueryChange}
        onSearch={onSearch}
      />

      {/* Active route ("/" or "/song/..." or "/local/...") renders here */}
      <Outlet />

      {/* Always mounted so navigation never interrupts playback */}
      <audio ref={player.audioRef} {...player.audioProps} />

      <PlayerBar
        track={player.currentTrack}
        isPlaying={player.isPlaying}
        isBuffering={player.isBuffering}
        playbackError={player.playbackError}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={player.volume}
        muted={player.muted}
        onOpenSongPage={onOpenSongPage}
        onTogglePlay={player.togglePlay}
        onSeekStart={player.startSeek}
        onSeekPreview={player.previewSeek}
        onSeekCommit={player.commitSeek}
        onVolumeChange={player.changeVolume}
        onToggleMute={player.toggleMute}
      />
    </div>
  );
}
