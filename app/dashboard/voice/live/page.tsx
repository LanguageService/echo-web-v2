"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Mic, MicOff, Square, Volume2, Headphones, Send, Loader2 } from "lucide-react";
import NoFundsModal from "@/components/NoFundsModal";
import { useLiveTranslation } from "@/hooks/useLiveTranslation";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function LivePage() {
  const router = useRouter();
  const params = useSearchParams();
  const source = params.get("inputLang") || "en";
  const target = params.get("outputLang") || "yo";
  const sourceName = params.get("inputName") || source.toUpperCase();
  const targetName = params.get("outputName") || target.toUpperCase();

  const [headphones, setHeadphones] = useState(false);
  const live = useLiveTranslation({ source, target, halfDuplex: !headphones });
  // Show the top-up modal for a funds error until the user dismisses that particular error.
  const [dismissedError, setDismissedError] = useState<object | null>(null);
  const showNoFunds = live.error?.code === "insufficient_funds" && dismissedError !== live.error;
  const bottomRef = useRef<HTMLDivElement>(null);

  const active = live.status === "connecting" || live.status === "listening" || live.status === "stopping";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [live.lines]);

  const statusLabel: Record<string, string> = {
    idle: "Ready",
    connecting: "Connecting…",
    listening: live.speaking ? "Speaking translation…" : live.muted ? "Muted" : "Listening",
    stopping: "Saving…",
    closed: "Session ended",
    error: "Stopped",
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-12 py-8 sm:py-12">
      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-gray-500 dark:text-gray-400 hover:text-orange-500 dark:hover:text-orange-400 mb-6 transition-colors"
      >
        <ArrowLeft size={18} /> Back
      </button>

      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-[#b9ced5] dark:border-gray-700 p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#0C141D] dark:text-white">Live conversation</h1>
            <p className="text-sm text-[#667085] dark:text-gray-400">
              {sourceName} → {targetName} · speak naturally, translation plays as you talk
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full font-medium ${
                live.status === "listening"
                  ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300"
                  : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
              }`}
            >
              {live.status === "listening" && <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />}
              {statusLabel[live.status]}
            </span>
            {active && <span className="tabular-nums text-gray-500 dark:text-gray-400">{fmt(live.elapsed)}</span>}
          </div>
        </div>

        {/* Transcript */}
        <div className="mt-6 h-[45vh] overflow-y-auto rounded-xl bg-[#F9FAFB] dark:bg-gray-800/60 border border-[#EAECF0] dark:border-gray-700 p-4 space-y-4">
          {live.lines.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-gray-400 dark:text-gray-500">
              <Mic className="w-10 h-10 mb-3" />
              <p>{active ? `Start speaking in ${sourceName}…` : "Press Start and speak. Your words and their translation appear here."}</p>
            </div>
          ) : (
            live.lines.map((l) => (
              <div key={l.id} className="grid md:grid-cols-2 gap-3">
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1">{sourceName}</p>
                  <p className="text-gray-800 dark:text-gray-200">{l.original || <span className="text-gray-400">…</span>}</p>
                </div>
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3">
                  <p className="text-xs font-semibold text-green-700 dark:text-green-300 mb-1 flex items-center gap-1">
                    {targetName} {!l.done && live.speaking && <Volume2 size={12} className="animate-pulse" />}
                  </p>
                  <p className="text-gray-800 dark:text-gray-200">{l.translated || <span className="text-gray-400">…</span>}</p>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {live.error && live.error.code !== "insufficient_funds" && (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400">{live.error.message}</p>
        )}
        {live.summary?.translation_id && (
          <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
            Saved to your history · {Math.round(live.summary.seconds)}s of audio.{" "}
            <button onClick={() => router.push("/dashboard/voice/history")} className="text-orange-500 hover:underline">
              View history
            </button>
          </p>
        )}

        {/* Controls */}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={headphones}
              disabled={active}
              onChange={(e) => setHeadphones(e.target.checked)}
              className="accent-orange-500"
            />
            <Headphones size={16} /> I&apos;m using headphones (allow talking over the translation)
          </label>

          <div className="flex items-center gap-3">
            {active && (
              <>
                <div className="w-24 h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden" title="Mic level">
                  <div className="h-full bg-orange-500 transition-[width] duration-100" style={{ width: `${Math.min(100, live.level * 160)}%` }} />
                </div>
                {live.engine === "turn" && (
                  <button
                    onClick={live.endTurn}
                    disabled={live.status !== "listening"}
                    className="border border-orange-500 text-orange-600 dark:text-orange-400 px-4 py-2 rounded-full text-sm font-semibold flex items-center gap-2"
                  >
                    <Send size={16} /> Translate now
                  </button>
                )}
                <button
                  onClick={() => live.setMuted(!live.muted)}
                  disabled={live.status !== "listening"}
                  className="w-11 h-11 rounded-full bg-[#F2F4F7] dark:bg-gray-700 hover:bg-[#E5E7EB] dark:hover:bg-gray-600 flex items-center justify-center dark:text-white"
                  title={live.muted ? "Unmute" : "Mute"}
                >
                  {live.muted ? <MicOff size={18} /> : <Mic size={18} />}
                </button>
              </>
            )}
            {active ? (
              <button
                onClick={live.stop}
                disabled={live.status === "stopping"}
                className="bg-red-500 hover:bg-red-600 disabled:bg-gray-400 text-white px-6 py-3 rounded-full text-sm font-semibold flex items-center gap-2"
              >
                {live.status === "stopping" ? <Loader2 size={16} className="animate-spin" /> : <Square size={16} />}
                Stop
              </button>
            ) : (
              <button
                onClick={live.start}
                className="bg-[#F79009] hover:bg-[#E68200] text-white px-6 py-3 rounded-full text-sm font-semibold flex items-center gap-2"
              >
                <Mic size={16} /> {live.status === "idle" ? "Start" : "Start again"}
              </button>
            )}
          </div>
        </div>
      </div>

      <NoFundsModal isOpen={showNoFunds} onClose={() => setDismissedError(live.error)} />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <LivePage />
    </Suspense>
  );
}
