"use client";

import { MicOff, Radio } from "lucide-react";
import Link from "next/link";
import { useState, useEffect } from "react";
import { fetchVoiceLanguages, type Language } from "@/lib/api";
import Badge from "@/components/Badge";
import LangCard from "@/components/LangCard";

export default function LanguageSelection() {
  const [languages, setLanguages] = useState<Language[]>([]);
  const [loading, setLoading] = useState(true);
  const [inputLang, setInputLang] = useState<Language | null>(null);
  const [outputLang, setOutputLang] = useState<Language | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLanguages = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchVoiceLanguages();
      setLanguages(data.languages);
      setInputLang(data.languages.find((l) => l.code === "en") || data.languages[0]);
      setOutputLang(data.languages.find((l) => l.code === "rw") || data.languages[1]);
    } catch {
      setError("Failed to load languages. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadLanguages(); }, []);

  const langQuery =
    inputLang && outputLang
      ? `inputLang=${inputLang.code}&outputLang=${outputLang.code}&inputName=${encodeURIComponent(inputLang.name)}&outputName=${encodeURIComponent(outputLang.name)}&inputNative=${encodeURIComponent(inputLang.native_name)}&outputNative=${encodeURIComponent(outputLang.native_name)}`
      : "";

  const swapLanguages = () => {
    setInputLang(outputLang);
    setOutputLang(inputLang);
  };

  return (
    <main className="min-h-screen african-geometric-pattern bg-background dark:bg-transparent px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6 pb-40">
      <div className="mt-14 text-center max-w-2xl mx-auto">
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0C141D] dark:text-white">
          Choose two languages
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#667085] dark:text-gray-400">
          Select any two languages you want to translate between. You can swap the direction later or let us auto-detect.
        </p>
      </div>

      {error ? (
        <div className="mt-10 max-w-4xl mx-auto text-center space-y-3">
          <p className="text-red-500 font-medium">{error}</p>
          <button
            onClick={loadLanguages}
            className="bg-orange-500 hover:bg-orange-600 text-white px-6 py-2 rounded-full text-sm font-semibold transition"
          >
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="mt-10 sm:mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-10 max-w-4xl mx-auto">
          {[1, 2].map((i) => (
            <div key={i} className="h-40 bg-gray-200 dark:bg-gray-700 animate-pulse rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="mt-10 sm:mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-10 max-w-4xl mx-auto">
          <LangCard
            step={1}
            code={inputLang!.code.toUpperCase()}
            flag={inputLang!.flag_emoji}
            label={inputLang!.name}
            type="Input Language"
            value={`${inputLang!.name} (${inputLang!.native_name})`}
            languages={languages}
            onSelect={setInputLang}
          />
          <LangCard
            step={2}
            code={outputLang!.code.toUpperCase()}
            flag={outputLang!.flag_emoji}
            label={outputLang!.name}
            type="Output Language"
            value={`${outputLang!.name} (${outputLang!.native_name})`}
            languages={languages}
            onSelect={setOutputLang}
            active
          />
        </div>
      )}

      {/* Bottom bar */}
      <div className="fixed bottom-4 left-4 right-4 sm:left-6 sm:right-6 lg:left-72 lg:right-10">
        <div className="bg-white dark:bg-gray-900 border border-[#b9ced5] dark:border-gray-700 rounded-2xl shadow-sm p-4 sm:p-6 flex flex-col sm:flex-row gap-4 sm:gap-0 items-center justify-between">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
            {inputLang && <Badge code={inputLang.code} label={inputLang.name} />}
            <button
              className="w-10 h-10 rounded-full bg-[#F2F4F7] dark:bg-gray-700 hover:bg-[#E5E7EB] dark:hover:bg-gray-600 flex items-center justify-center cursor-pointer transition-colors dark:text-white"
              onClick={swapLanguages}
              disabled={!inputLang || !outputLang}
            >
              ↔
            </button>
            {outputLang && <Badge code={outputLang.code} label={outputLang.name} />}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <Link href={langQuery ? `/dashboard/voice/live?${langQuery}` : "#"}>
              <button
                disabled={!inputLang || !outputLang}
                className="w-full sm:w-auto border border-[#F79009] text-[#F79009] hover:bg-orange-50 dark:hover:bg-orange-900/20 disabled:opacity-50 px-6 py-3 rounded-full text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Radio className="w-4 h-4" />
                Live conversation
              </button>
            </Link>
            <Link href={langQuery ? `/dashboard/voice/translate?${langQuery}` : "#"}>
              <button
                disabled={!inputLang || !outputLang}
                className="w-full sm:w-auto bg-[#F79009] hover:bg-[#E68200] disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white px-6 sm:px-8 py-3 rounded-full text-sm font-semibold shadow flex items-center justify-center gap-2"
              >
                <MicOff className="w-4 h-4" />
                Start Translating
              </button>
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
