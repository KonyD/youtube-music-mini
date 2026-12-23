import { useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Events } from "@wailsio/runtime";
import {
  Download,
  DeleteFromLibrary,
  ListLibrary,
  Search,
} from "../bindings/yt-music-mini/musicservice";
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

export default function App() {
  const navigate = useNavigate();
  const { deps, isReady, retry } = useDeps();
  const player = useAudioPlayer();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [library, setLibrary] = useState<LocalTrack[]>([]);
  const [downloads, setDownloads] = useState<Record<string, DownloadProgress>>(
    {},
  );
  const [deletingName, setDeletingName] = useState<string | null>(null);

  const loaded = useConfigStore((s) => s.loaded);
  const loadConfig = useConfigStore((s) => s.loadConfig);
  const syncSystemTheme = useConfigStore((s) => s.syncSystemTheme);

  useEffect(() => {
    void loadConfig();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", syncSystemTheme);
    return () => media.removeEventListener("change", syncSystemTheme);
  }, [loadConfig, syncSystemTheme]);

  const handleDeleteLocalTrack = async (item: LocalTrack) => {
    if (deletingName) return;
    setDeletingName(item.name);

    try {
      // Stop and detach <audio> before removing the file from disk
      if (player.currentTrack?.url === item.url) {
        player.clearTrack();
      }

      await DeleteFromLibrary(item.name);

      setLibrary((prev) => prev.filter((entry) => entry.name !== item.name));

      const id = extractVideoId(item.name);
      if (id) {
        setDownloads((prev) => {
          if (!(id in prev)) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    } catch (err) {
      console.error("DeleteFromLibrary failed:", err);
    } finally {
      setDeletingName(null);
    }
  };

  const localById = useMemo(() => {
    const map = new Map<string, LocalTrack>();
    for (const item of library) {
      const id = extractVideoId(item.name);
      if (id) map.set(id, item);
    }
    return map;
  }, [library]);

  const savedIds = useMemo(() => new Set(localById.keys()), [localById]);

  const refreshLibrary = async () => {
    try {
      const items = await ListLibrary();
      setLibrary(items ?? []);
    } catch (err) {
      console.error("ListLibrary failed:", err);
    }
  };

  useEffect(() => {
    refreshLibrary();
    const off = Events.On("download:progress", (event) => {
      const data = event.data as DownloadProgress;
      setDownloads((prev) => ({ ...prev, [data.videoId]: data }));
      if (data.status === "done") {
        refreshLibrary();
      }
    });
    return () => off();
  }, []);

  const handleSearch = async () => {
    if (!query.trim() || !isReady) return;
    navigate("/");
    setSearching(true);
    setSearchError(null);
    try {
      const items = await Search(query);
      setResults(items ?? []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : String(err));
    } finally {
      setSearching(false);
    }
  };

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
    if (!isReady || downloads[videoId]?.status === "downloading") return;

    setDownloads((prev) => ({
      ...prev,
      [videoId]: { videoId, percent: 0, status: "downloading" },
    }));

    try {
      await Download(videoId);
    } catch (err) {
      setDownloads((prev) => ({
        ...prev,
        [videoId]: {
          videoId,
          percent: 0,
          status: "error",
          error: err instanceof Error ? err.message : String(err),
        },
      }));
    }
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
            query={query}
            searching={searching}
            onQueryChange={setQuery}
            onSearch={handleSearch}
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
