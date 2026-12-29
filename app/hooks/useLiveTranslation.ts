"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LiveTranslationSession,
  type LiveEngine,
  type LiveStatus,
  type LiveSummary,
} from "@/lib/liveTranslation";

export interface TranscriptLine {
  id: number;
  original: string;
  translated: string;
  done: boolean;
}

export function useLiveTranslation(opts: { source: string; target: string; engine?: LiveEngine; halfDuplex?: boolean }) {
  const [status, setStatus] = useState<LiveStatus>("idle");
  const [engine, setEngine] = useState<LiveEngine | null>(null);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [level, setLevel] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMutedState] = useState(false);
  const [error, setError] = useState<{ code?: string; message: string } | null>(null);
  const [summary, setSummary] = useState<LiveSummary | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const session = useRef<LiveTranslationSession | null>(null);
  const nextId = useRef(1);

  // Append streamed text to the current (open) line; start a new line after a turn completes.
  const append = (field: "original" | "translated", text: string) =>
    setLines((prev) => {
      const last = prev[prev.length - 1];
      if (!last || last.done) {
        const line: TranscriptLine = { id: nextId.current++, original: "", translated: "", done: false };
        line[field] = text.trimStart();
        return [...prev, line];
      }
      return [...prev.slice(0, -1), { ...last, [field]: last[field] + text }];
    });

  const start = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      setError({ code: "unauthenticated", message: "Please sign in to use live translation." });
      return;
    }
    setError(null);
    setSummary(null);
    setLines([]);
    setElapsed(0);
    const s = new LiveTranslationSession(
      { source: opts.source, target: opts.target, engine: opts.engine, halfDuplex: opts.halfDuplex },
      {
        onStatus: setStatus,
        onReady: (info) => setEngine(info.engine),
        onInputTranscript: (t) => append("original", t),
        onOutputTranscript: (t) => append("translated", t),
        onTurnComplete: () =>
          setLines((prev) => (prev.length ? [...prev.slice(0, -1), { ...prev[prev.length - 1], done: true }] : prev)),
        onLevel: setLevel,
        onSpeaking: setSpeaking,
        onError: setError,
        onSummary: setSummary,
      },
    );
    session.current = s;
    await s.start(token);
  }, [opts.source, opts.target, opts.engine, opts.halfDuplex]);

  const stop = useCallback(() => session.current?.stop(), []);
  const endTurn = useCallback(() => session.current?.endTurn(), []);
  const setMuted = useCallback((m: boolean) => {
    session.current?.setMuted(m);
    setMutedState(m);
  }, []);

  useEffect(() => {
    if (status !== "listening") return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [status]);

  // Close the session if the user navigates away mid-conversation.
  useEffect(() => () => session.current?.stop(), []);

  return { status, engine, lines, level, speaking, muted, error, summary, elapsed, start, stop, endTurn, setMuted };
}
