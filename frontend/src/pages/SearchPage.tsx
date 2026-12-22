import type {
  DownloadProgress,
  LocalTrack,
  Track,
} from "../../bindings/yt-music-mini/models";
import { SearchResults } from "../components/SearchResults";
import { LibraryList } from "../components/LibraryList";

interface SearchPageProps {
  results: Track[];
  downloads: Record<string, DownloadProgress>;
  savedIds: Set<string>;
  currentTrackId: string | null;
  currentTrackUrl: string | null;
  library: LocalTrack[];
  disabled: boolean;
  searchError: string | null;
  onSelectSearchTrack: (track: Track) => void;
  onSelectLocalTrack: (track: LocalTrack) => void;
  deletingName: string | null;
  onDeleteLocalTrack: (track: LocalTrack) => void;
  onDownload: (videoId: string) => void;
}

export function SearchPage({
  results,
  downloads,
  savedIds,
  currentTrackId,
  currentTrackUrl,
  library,
  disabled,
  searchError,
  onSelectSearchTrack,
  onSelectLocalTrack,
  deletingName,
  onDeleteLocalTrack,
  onDownload,
}: SearchPageProps) {
  return (
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden p-5 md:grid-cols-3">
      <SearchResults
        results={results}
        downloads={downloads}
        savedIds={savedIds}
        currentTrackId={currentTrackId}
        disabled={disabled}
        error={searchError}
        onSelect={onSelectSearchTrack}
        onDownload={onDownload}
      />
      <LibraryList
        items={library}
        currentTrackUrl={currentTrackUrl}
        deletingName={deletingName}
        onSelect={onSelectLocalTrack}
        onDelete={onDeleteLocalTrack}
      />
    </main>
  );
}
