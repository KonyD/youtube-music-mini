import { useEffect, useRef, useState } from "react";
import type { PlayableTrack } from "../types";

export function useAudioPlayer() {
  const [currentTrack, setCurrentTrack] = useState<PlayableTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const seekingRef = useRef(false);
  const pendingSeekRef = useRef<number | null>(null);

  const trackUrl = currentTrack?.url;
  const knownDuartion = currentTrack?.duration;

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
    setVolume(val);
    setMuted(shouldMute);
    if (audioRef.current) {
      audioRef.current.volume = val;
      audioRef.current.muted = shouldMute;
    }
  };

  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
      if (!nextMuted && volume === 0) {
        setVolume(1);
        audioRef.current.volume = 1;
      }
    }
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
  };

  const audioProps = {
    src: currentTrack?.url,
    preload: "auto" as const,
    onPlay: () => setIsPlaying(true),
    onplaying: () => {
      setIsPlaying(true);
      setIsBuffering(false);
      setPlaybackError(null);
    },
    onwaiting: () => setIsBuffering(true),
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
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (Number.isFinite(e.currentTarget.duration)) {
        setDuration(e.currentTarget.duration);
      }
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLAudioElement>) => {
      if (!seekingRef.current) {
        setCurrentTime(e.currentTarget.currentTime);
      }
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
  };
}
