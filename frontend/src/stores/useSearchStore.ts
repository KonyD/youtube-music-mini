import { create } from "zustand";
import { Track } from "../../bindings/yt-music-mini";
import { Search } from "../../bindings/yt-music-mini/musicservice";

interface SearchState {
  query: string;
  results: Track[];
  searching: boolean;
  error: string | null;
  setQuery: (query: string) => void;
  search: () => Promise<void>;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  query: "",
  results: [],
  searching: false,
  error: null,
  setQuery: (query: string) => set({ query }),
  search: async () => {
    const q = get().query.trim();
    if (!q) return;

    set({ searching: true, error: null });

    try {
      const items = await Search(q);
      set({ results: items ?? [] });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : String(err) });
    } finally {
      set({ searching: false });
    }
  },
}));
