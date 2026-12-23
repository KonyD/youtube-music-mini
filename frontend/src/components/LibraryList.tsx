import { MdDelete } from "react-icons/md";
import type { LocalTrack } from "../../bindings/yt-music-mini/models";
import { ActionMenu } from "./ActionMenu";
import { useLibraryStore } from "../stores/useLibraryStore";

interface LibraryListProps {
  currentTrackUrl: string | null;
  onSelect: (track: LocalTrack) => void;
}

export function LibraryList({ currentTrackUrl, onSelect }: LibraryListProps) {
  const items = useLibraryStore((s) => s.library);
  const deletingName = useLibraryStore((s) => s.deletingName);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);

  window.addEventListener("focus", () => void loadLibrary());

  return (
    <section className="flex min-h-0 flex-col rounded-2xl bg-panel ring-1 ring-line p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-fg-muted">
        Library ({items.length})
      </h2>

      <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
        {items.map((item) => {
          const active = currentTrackUrl === item.url;
          const deleting = deletingName === item.name;

          return (
            <div
              key={item.name}
              className={`group flex items-center gap-2 rounded-lg px-2 py-1.5 transition ${
                active
                  ? "bg-active text-fg"
                  : "text-fg-secondary hover:bg-hover"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(item)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-sm"
              >
                <span className="min-w-0 truncate">{item.title}</span>
              </button>

              <ActionMenu
                ariaLabel={`Options for ${item.title}`}
                showOnHover
                items={[
                  {
                    label: deleting ? "Deleting..." : "Delete",
                    icon: <MdDelete size={18} />,
                    danger: true,
                    disabled: deleting,
                    onClick: () => {
                      void deleteTrack(item);
                    },
                  },
                ]}
              />
            </div>
          );
        })}

        {!items.length && (
          <p className="py-12 text-center text-sm text-fg-subtle">
            No downloaded tracks yet.
          </p>
        )}
      </div>
    </section>
  );
}
