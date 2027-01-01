import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayableTrack, BufferedRange } from "../types";
import { useConfigStore } from "../stores/useConfigStore";

function readBufferedRanges(audio: HTMLAudioElement): BufferedRange[] {
  const { buffered, duration } = audio;
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const ranges: BufferedRange[] = [];

  for (let i = 0; i < buffered.length; i++) {
    const start = Math.max(0, Math.min(duration, buffered.start(i)));
    const end = Math.max(start, Math.min(duration, buffered.end(i)));
    if (end > start) {
      ranges.push({ start, end });
    }
  }

  return ranges;
}

function areRangesEqual(a: BufferedRange[], b: BufferedRange[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].start !== b[i].start || a[i].end !== b[i].end) return false;
  }
  return true;
}

export function useAudioPlayer() {
  const [currentTrack, setCurrentTrack] = useState<PlayableTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const volume = useConfigStore((s) => s.config.volume);
  const muted = useConfigStore((s) => s.config.muted);
  const updateConfig = useConfigStore((s) => s.updateConfig);
  const [bufferedRanges, setBufferedRanges] = useState<BufferedRange[]>([]);

  const audioRef = useRef<HTMLAudioElement>(null);
  const seekingRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);

  const trackUrl = currentTrack?.url;
  const knownDuartion = currentTrack?.duration;

  const syncBuffered = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = readBufferedRanges(audio);
    setBufferedRanges((prev) => (areRangesEqual(prev, next) ? prev : next));
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted = muted;
  }, [volume, muted, trackUrl]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;

    setPlaybackError(null);
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(knownDuartion ?? 0);

    el.play().catch((err) => {
      // AbortError happens normally if the user switches tracks mid-load
      if (err?.name === "AbortError") return;
      setIsBuffering(false);
      setPlaybackError("Could not start playback");
      console.error(err);
    });
  }, [trackUrl, knownDuartion]);

  const commitSeek = (val: number) => {
    const el = audioRef.current;
    seekingRef.current = false;
    pendingSeekRef.current = null;
    if (!el || !el.src) return;

    el.currentTime = val;
    setCurrentTime(val);
    if (el.paused) {
      el.play().catch(console.error);
    }
  };

  // Prevent stuck seek state if the user drags off the slider before releasing
  useEffect(() => {
    const handlePointerUp = () => {
      if (!seekingRef.current) return;
      const val = pendingSeekRef.current ?? audioRef.current?.currentTime ?? 0;
      commitSeek(val);
    };
    window.addEventListener("pointerup", handlePointerUp);
    return () => window.removeEventListener("pointerup", handlePointerUp);
  }, []);

  const playTrack = (track: PlayableTrack) => {
    const el = audioRef.current;
    if (currentTrack?.url === track.url && el) {
      if (el.paused) el.play().catch(console.error);
      else el.pause();
      return;
    }
    setCurrentTrack(track);
    setBufferedRanges([]);
  };

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !currentTrack) return;
    if (el.paused) el.play().catch(console.error);
    else el.pause();
  };

  const startSeek = () => {
    seekingRef.current = true;
  };

  const previewSeek = (val: number) => {
    pendingSeekRef.current = val;
    setCurrentTime(val);
  };

  const changeVolume = (val: number) => {
    const shouldMute = val === 0;
    if (audioRef.current) {
      audioRef.current.volume = val;
      audioRef.current.muted = shouldMute;
    }
    updateConfig({ volume: val, muted: shouldMute }, { debounce: true });
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    const nextVolume = !nextMuted && volume === 0 ? 1 : volume;
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
      audioRef.current.volume = nextVolume;
    }
    updateConfig({ volume: nextVolume, muted: nextMuted });
  };

  const clearTrack = () => {
    const el = audioRef.current;
    seekingRef.current = false;
    pendingSeekRef.current = null;

    if (el) {
      el.pause();
      el.removeAttribute("src");
      el.load();
    }

    setCurrentTrack(null);
    setIsPlaying(false);
    setIsBuffering(false);
    setPlaybackError(null);
    setCurrentTime(0);
    setDuration(0);
    setBufferedRanges([]);
  };

  const audioProps = {
    src: currentTrack?.url,
    preload: "auto" as const,
    onPlay: () => setIsPlaying(true),
    onPlaying: () => {
      setIsPlaying(true);
      setIsBuffering(false);
      setPlaybackError(null);
    },
    onWaiting: () => setIsBuffering(true),
    onCanPlay: () => setIsBuffering(false),
    onPause: () => {
      setIsPlaying(false);
      setIsBuffering(false);
    },
    onEnded: () => {
      setIsPlaying(false);
      setIsBuffering(false);
    },
    onError: () => {
      if (!trackUrl) return;
      setIsBuffering(false);
      setIsPlaying(false);
      setPlaybackError("Failed to load audio stream.");
    },
    onProgress: syncBuffered,
    onDurationChange: syncBuffered,
    onSeeked: syncBuffered,
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (Number.isFinite(e.currentTarget.duration)) {
        setDuration(e.currentTarget.duration);
      }
      syncBuffered();
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (!seekingRef.current) {
        setCurrentTime(e.currentTarget.currentTime);
      }
      syncBuffered();
    },
  };

  return {
    audioRef,
    audioProps,
    currentTrack,
    isPlaying,
    isBuffering,
    playbackError,
    currentTime,
    duration,
    volume,
    muted,
    playTrack,
    togglePlay,
    startSeek,
    previewSeek,
    commitSeek,
    changeVolume,
    toggleMute,
    clearTrack,
    bufferedRanges,
  };
}
