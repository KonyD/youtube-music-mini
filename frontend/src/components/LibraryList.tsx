import { MdDelete } from "react-icons/md";
import type { LocalTrack } from "../../bindings/yt-music-mini/models";
import { ActionMenu } from "./ActionMenu";

interface LibraryListProps {
  items: LocalTrack[];
  currentTrackUrl: string | null;
  deletingName: string | null;
  onSelect: (track: LocalTrack) => void;
  onDelete: (track: LocalTrack) => void;
}

export function LibraryList({
  items,
  currentTrackUrl,
  deletingName,
  onSelect,
  onDelete,
}: LibraryListProps) {
  return (
    <section className="flex min-h-0 flex-col rounded-2xl bg-gray-900/70 p-4">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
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
                  ? "bg-gray-700/40 text-white"
                  : "text-slate-300 hover:bg-gray-800"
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
                    onClick: () => onDelete(item),
                  },
                ]}
              />
            </div>
          );
        })}

        {!items.length && (
          <p className="py-12 text-center text-sm text-slate-500">
            No downloaded tracks yet.
          </p>
        )}
      </div>
    </section>
  );
}
