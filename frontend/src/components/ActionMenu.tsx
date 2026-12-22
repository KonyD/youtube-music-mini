import { useEffect, useState, type ReactNode } from "react";
import { MdMoreVert } from "react-icons/md";

export interface ActionMenuItem {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
  onClick: () => void;
}

interface ActionMenuProps {
  items: ActionMenuItem[];
  ariaLabel?: string;
  iconSize?: number;
  showOnHover?: boolean;
  triggerClassName?: string;
}

function getScrollBounds(el: HTMLElement): { top: number; bottom: number } {
  let parent = el.parentElement;
  while (parent) {
    const { overflowY } = getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") {
      const rect = parent.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    }
    parent = parent.parentElement;
  }
  return { top: 0, bottom: window.innerHeight };
}

export function ActionMenu({
  items,
  ariaLabel = "Options",
  iconSize = 18,
  showOnHover = false,
  triggerClassName,
}: ActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  if (!items.length) return null;

  const toggleMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const btnRect = e.currentTarget.getBoundingClientRect();
    const bounds = getScrollBounds(e.currentTarget);
    const estimatedHeight = items.length * 42 + 12;
    const spaceBelow = bounds.bottom - btnRect.bottom;
    const spaceAbove = btnRect.top - bounds.top;

    setOpenUp(spaceBelow < estimatedHeight && spaceAbove >= estimatedHeight);
    setIsOpen(true);
  };

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        onClick={toggleMenu}
        className={`cursor-pointer transition focus-visible:opacity-100 ${
          triggerClassName ??
          "rounded-md p-1 text-slate-400 hover:bg-gray-700/60 hover:text-white"
        } ${
          showOnHover && !isOpen
            ? "opacity-0 group-hover:opacity-100"
            : "opacity-100"
        }`}
      >
        <MdMoreVert size={iconSize} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen(false);
            }}
          />

          <div
            role="menu"
            className={`absolute right-0 z-20 w-44 overflow-hidden rounded-lg border border-gray-700 bg-gray-900 shadow-xl ${
              openUp ? "bottom-full mb-2" : "mt-2"
            }`}
          >
            {items.map((item, idx) => {
              const showDivider = item.divider || (item.danger && idx > 0);
              return (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(false);
                    item.onClick();
                  }}
                  className={`flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    showDivider ? "border-t border-gray-700" : ""
                  } ${
                    item.danger
                      ? "text-red-500 hover:bg-red-500/10"
                      : "text-white hover:bg-gray-800"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
