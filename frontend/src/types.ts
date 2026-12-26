export interface PlayableTrack {
  id: string | null; // 11-char YouTube video ID when known
  title: string;
  artist?: string;
  thumbnail?: string;
  duration?: number;
  url: string; // "/audio/stream/<id>" or "/audio/<filename>"
  source: "stream" | "local";
}

export interface BufferedRange {
  start: number;
  end: number;
}

const LOCAL_ID_RE = /\[([a-zA-Z0-9_-]{11})\]\.[^.]+$/;

export function extractVideoId(fileName: string): string | null {
  const match = LOCAL_ID_RE.exec(fileName);
  return match ? match[1] : null;
}
