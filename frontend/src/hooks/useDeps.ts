import { useEffect, useState } from "react";
import { Events } from "@wailsio/runtime";
import {
  GetDepsStatus,
  RetryDependencies,
} from "../../bindings/yt-music-mini/musicservice";
import type { DepsState } from "../../bindings/yt-music-mini/models";

export function useDeps() {
  const [deps, setDeps] = useState<DepsState | null>(null);

  useEffect(() => {
    let active = true;
    let receivedEvent = false;

    const off = Events.On("deps:status", (event) => {
      if (!active) return;
      receivedEvent = true;
      setDeps(event.data as DepsState);
    });

    GetDepsStatus()
      .then((state) => {
        if (active && !receivedEvent) {
          setDeps(state);
        }
      })
      .catch(console.error);

    return () => {
      active = false;
      off();
    };
  }, []);

  return {
    deps,
    isReady: Boolean(deps?.ready),
    retry: () => {
      RetryDependencies().catch(console.error);
    },
  };
}
