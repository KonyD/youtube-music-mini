import { create } from "zustand";
import { DownloadProgress, LocalTrack } from "../../bindings/yt-music-mini";
import { extractVideoId } from "../types";
import {
  DeleteFromLibrary,
  Download,
  GetDownloads,
  ListLibrary,
} from "../../bindings/yt-music-mini/musicservice";

function buildLookups(library: LocalTrack[]) {
  const localById = new Map<string, LocalTrack>();
  const savedIds = new Set<string>();

  for (const item of library) {
    const id = extractVideoId(item.name);
    if (!id) continue;
    localById.set(id, item);
    savedIds.add(id);
  }

  return { localById, savedIds };
}

interface LibraryState {
  library: LocalTrack[];
  localById: Map<string, LocalTrack>;
  savedIds: Set<string>;
  downloads: Record<string, DownloadProgress>;
  deletingName: string | null;

  setLibrary: (library: LocalTrack[]) => void;
  loadLibrary: () => Promise<void>;
  loadDownloads: () => Promise<void>;
  setDownloadProgress: (progress: DownloadProgress) => void;
  downloadTrack: (videoId: string) => Promise<void>;
  deleteTrack: (track: LocalTrack) => Promise<boolean>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  library: [],
  localById: new Map(),
  savedIds: new Set(),
  downloads: {},
  deletingName: null,

  setLibrary: (library) => set({ library, ...buildLookups(library) }),

  loadLibrary: async () => {
    try {
      const items = await ListLibrary();
      get().setLibrary(items ?? []);
    } catch (err) {
      console.error("ListLibrary failed:", err);
    }
  },

  loadDownloads: async () => {
    try {
      const items = await GetDownloads();
      const downloads: Record<string, DownloadProgress> = {};
      for (const item of items ?? []) {
        if (item.videoId) downloads[item.videoId] = item;
      }
      set({ downloads });
    } catch (err) {
      console.error("GetDownloads failed:", err);
    }
  },

  setDownloadProgress: (progress) => {
    const prev = get().downloads[progress.videoId];

    set((state) => ({
      downloads: {
        ...state.downloads,
        [progress.videoId]: progress,
      },
    }));

    if (progress.status === "done" && prev?.status !== "done") {
      void get().loadLibrary();
    }
  },

  downloadTrack: async (videoId) => {
    if (!videoId) return;

    const current = get().downloads[videoId];
    if (current?.status === "downloading" || get().savedIds.has(videoId)) {
      return;
    }

    set((state) => ({
      downloads: {
        ...state.downloads,
        [videoId]: {
          ...state.downloads[videoId],
          status: "downloading",
          percent: 0,
          error: "",
        } as DownloadProgress,
      },
    }));

    try {
      await Download(videoId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      set((state) => ({
        downloads: {
          ...state.downloads,
          [videoId]: {
            ...state.downloads[videoId],
            status: "error",
            percent: 0,
            error: message,
          } as DownloadProgress,
        },
      }));
    }
  },

  deleteTrack: async (track) => {
    if (get().deletingName === track.name) return false;

    set({ deletingName: track.name });
    try {
      await DeleteFromLibrary(track.name);

      const id = extractVideoId(track.name);
      set((state) => {
        const nextLibrary = state.library.filter(
          (item) => item.name !== track.name,
        );
        const nextDownloads = { ...state.downloads };
        if (id) delete nextDownloads[id];

        return {
          library: nextLibrary,
          downloads: nextDownloads,
          ...buildLookups(nextLibrary),
        };
      });

      return true;
    } catch (err) {
      console.error("DeleteTrack failed:", err);
      return false;
    } finally {
      set((state) =>
        state.deletingName === track.name ? { deletingName: null } : state,
      );
    }
  },
}));
