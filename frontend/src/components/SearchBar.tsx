import { BsSearch } from "react-icons/bs";
import { useConfigStore } from "../stores/useConfigStore";
import { MdBrightnessAuto, MdDarkMode, MdLightMode } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import { useSearchStore } from "../stores/useSearchStore";

interface SearchBarProps {
  disabled: boolean;
}

export function SearchBar({ disabled }: SearchBarProps) {
  const navigate = useNavigate();
  const query = useSearchStore((s) => s.query);
  const searching = useSearchStore((s) => s.searching);
  const setQuery = useSearchStore((s) => s.setQuery);
  const search = useSearchStore((s) => s.search);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || !query.trim()) return;
    navigate("/");
    search();
  };

  const theme = useConfigStore((s) => s.config.theme);
  const cycleTheme = useConfigStore((s) => s.cycleTheme);

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-3 border-b border-line px-5 py-4"
    >
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search songs or artists..."
        className="min-w-0 flex-1 rounded-xl bg-surface text-fg placeholder:text-fg-subtle px-4 py-2.5 text-sm outline-none ring-1 ring-line-strong focus:ring-fg-muted"
      />
      <button
        type="submit"
        disabled={disabled || searching}
        className="shrink-0 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-fg transition hover:bg-primary-hover disabled:opacity-50"
      >
        {searching ? (
          "Searching..."
        ) : (
          <span className="flex flex-row items-center gap-2">
            <BsSearch className="w-4 h-4" /> Search
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={cycleTheme}
        title={`Theme: ${theme}`}
        aria-label={`Theme: ${theme}. Click to switch.`}
        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-surface text-fg-secondary ring-1 ring-line-strong transition hover:bg-hover hover:text-fg"
      >
        {theme === "dark" ? (
          <MdDarkMode className="h-5 w-5" />
        ) : theme === "light" ? (
          <MdLightMode className="h-5 w-5" />
        ) : (
          <MdBrightnessAuto className="h-5 w-5" />
        )}
      </button>
    </form>
  );
}
