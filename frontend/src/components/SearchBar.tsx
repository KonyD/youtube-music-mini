import { BsSearch } from "react-icons/bs";

interface SearchBarProps {
  query: string;
  searching: boolean;
  disabled: boolean;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
}

export function SearchBar({
  query,
  searching,
  disabled,
  onQueryChange,
  onSearch,
}: SearchBarProps) {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-3 border-b border-slate-800 px-5 py-4"
    >
      <input
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Search songs or artists..."
        className="min-w-0 flex-1 rounded-xl bg-gray-900 px-4 py-2.5 text-sm outline-none ring-1 ring-slate-300 focus:ring-slate-400"
      />
      <button
        type="submit"
        disabled={disabled || searching}
        className="shrink-0 rounded-xl bg-rose-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-rose-800 disabled:opacity-50"
      >
        {searching ? (
          "Searching..."
        ) : (
          <span className="flex flex-row items-center gap-2">
            <BsSearch className="w-4 h-4" /> Search
          </span>
        )}
      </button>
    </form>
  );
}
