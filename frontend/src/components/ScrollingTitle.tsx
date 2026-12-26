import { useLayoutEffect, useRef, useState } from "react";

export function ScrollingTitle({ text }: { text: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLHeadingElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const measure = () => {
      setIsOverflowing(textEl.scrollWidth - container.clientWidth > 1);
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    ro.observe(textEl);
    return () => ro.disconnect();
  }, [text]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden ${isOverflowing ? "fade-edges" : ""}`}
    >
      <h1
        key={text}
        ref={textRef}
        className={`w-max whitespace-nowrap text-2xl font-semibold text-fg ${
          isOverflowing
            ? "animate-text-scroll hover:[animation-play-state:paused]"
            : "mx-auto"
        }`}
      >
        <span className={`shrink-0 ${isOverflowing ? "pr-12" : ""}`}>
          <span ref={textRef} className="inline-block">
            {text}
          </span>
        </span>
        {isOverflowing && (
          <span aria-hidden="true" className="shrink-0 pr-12">
            {text}
          </span>
        )}
      </h1>
    </div>
  );
}
