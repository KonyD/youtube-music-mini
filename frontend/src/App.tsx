import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Events } from "@wailsio/runtime";
import type {
  DownloadProgress,
  LocalTrack,
  Track,
} from "../bindings/yt-music-mini/models";
import { extractVideoId } from "./types";
import { useDeps } from "./hooks/useDeps";
import { useAudioPlayer } from "./hooks/useAudioPlayer";
import { Layout } from "./components/Layout";
import { SearchPage } from "./pages/SearchPage";
import { SongPage } from "./pages/SongPage";
import { useConfigStore } from "./stores/useConfigStore";
import { useLibraryStore } from "./stores/useLibraryStore";
import { useSearchStore } from "./stores/useSearchStore";

export default function App() {
  const navigate = useNavigate();
  const { deps, isReady, retry } = useDeps();
  const player = useAudioPlayer();

  const loaded = useConfigStore((s) => s.loaded);
  const loadConfig = useConfigStore((s) => s.loadConfig);
  const syncSystemTheme = useConfigStore((s) => s.syncSystemTheme);

  const results = useSearchStore((s) => s.results);
  const searchError = useSearchStore((s) => s.error);

  const library = useLibraryStore((s) => s.library);
  const localById = useLibraryStore((s) => s.localById);
  const savedIds = useLibraryStore((s) => s.savedIds);
  const downloads = useLibraryStore((s) => s.downloads);
  const deletingName = useLibraryStore((s) => s.deletingName);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const loadDownloads = useLibraryStore((s) => s.loadDownloads);
  const setDownloadProgress = useLibraryStore((s) => s.setDownloadProgress);
  const downloadTrack = useLibraryStore((s) => s.downloadTrack);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);

  useEffect(() => {
    void loadConfig();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", syncSystemTheme);
    return () => media.removeEventListener("change", syncSystemTheme);
  }, [loadConfig, syncSystemTheme]);

  useEffect(() => {
    void loadLibrary();
    void loadDownloads();
    const off = Events.On("download:progress", (event) => {
      const data = event.data as DownloadProgress | undefined;
      if (data) setDownloadProgress(data);
    });
    return () => off();
  }, [loadLibrary, loadDownloads, setDownloadProgress]);

  const handleSelectSearchTrack = (track: Track) => {
    const local = localById.get(track.id);
    player.playTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      thumbnail: track.thumbnail,
      duration: track.duration,
      url: local ? local.url : `/audio/stream/${track.id}`,
      source: local ? "local" : "stream",
    });
    navigate(`/song/${track.id}`);
  };

  const handleSelectLocalTrack = (item: LocalTrack) => {
    const id = extractVideoId(item.name);
    const matchingSearchTrack = id
      ? results.find((r) => r.id === id)
      : undefined;

    player.playTrack({
      id,
      title: item.title,
      artist: matchingSearchTrack?.artist,
      thumbnail:
        matchingSearchTrack?.thumbnail ??
        (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined),
      duration: matchingSearchTrack?.duration,
      url: item.url,
      source: "local",
    });

    if (id) {
      navigate(`/song/${id}`);
    } else {
      navigate(`/local/${encodeURIComponent(item.name)}`);
    }
  };

  const handleOpenSongPage = () => {
    const track = player.currentTrack;
    if (!track) return;
    if (track.id) {
      navigate(`/song/${track.id}`);
      return;
    }
    const rawName = decodeURIComponent(track.url.replace(/^\/audio\//, ""));
    navigate(`/local/${encodeURIComponent(rawName)}`);
  };

  const handleDownload = async (videoId: string) => {
    if (!isReady) return;
    void downloadTrack(videoId);
  };

  const handleDeleteLocalTrack = (track: LocalTrack) => {
    void deleteTrack(track);
  };

  const songPage = (
    <SongPage
      currentTrack={player.currentTrack}
      isPlaying={player.isPlaying}
      isBuffering={player.isBuffering}
      playbackError={player.playbackError}
      downloads={downloads}
      localById={localById}
      library={library}
      results={results}
      disabled={!isReady}
      onPlayTrack={player.playTrack}
      onTogglePlay={player.togglePlay}
      onDownload={handleDownload}
    />
  );

  if (!loaded) return null;

  return (
    <Routes>
      <Route
        element={
          <Layout
            deps={deps}
            isReady={isReady}
            onRetryDeps={retry}
            player={player}
            onOpenSongPage={handleOpenSongPage}
          />
        }
      >
        <Route
          path="/"
          element={
            <SearchPage
              results={results}
              downloads={downloads}
              savedIds={savedIds}
              currentTrackId={player.currentTrack?.id ?? null}
              currentTrackUrl={player.currentTrack?.url ?? null}
              library={library}
              disabled={!isReady}
              searchError={searchError}
              onSelectSearchTrack={handleSelectSearchTrack}
              onSelectLocalTrack={handleSelectLocalTrack}
              deletingName={deletingName}
              onDeleteLocalTrack={handleDeleteLocalTrack}
              onDownload={handleDownload}
            />
          }
        />
        <Route path="/song/:videoId" element={songPage} />
        <Route path="/local/:fileName" element={songPage} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
