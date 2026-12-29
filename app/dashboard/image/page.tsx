"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { ImageIcon, Upload, X, Loader2, Copy, Check, Camera, Clock, ArrowRight, ScanText, Download, Wand2 } from "lucide-react";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import NoFundsModal from "@/components/NoFundsModal";
import {
  startImageTranslation, fetchImageTranslation, fetchImageHistory, hasSufficientBalance, imageRecordToResult,
  type Language, type ImageTranslationResult, type ImageTranslationRecord,
} from "@/lib/api";
import { copyToClipboard } from "@/lib/utils";
import { useToast } from "@/hooks/useToast";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/heic", "image/heif"];
const ACCEPTED_EXT = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".heic", ".heif"];
const MAX_SIZE_MB = 10;
const POLL_MS = 2000;
const GIVE_UP_MS = 5 * 60 * 1000;
const isRunning = (status: string) => status === "PENDING" || status === "PROCESSING";
const isDrawing = (status?: string) => status === "pending" || status === "generating";
const MAKE_IMAGE_KEY = "echo.image.makeTranslatedImage";

/** Save the translated picture; opens it in a tab when the browser blocks the download. */
async function downloadImage(url: string, name: string) {
  try {
    const blob = await (await fetch(url)).blob();
    const href = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), {
      href, download: `${name}.${blob.type.includes("jpeg") ? "jpg" : "png"}`,
    });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

type Status = "idle" | "processing" | "done" | "error";

function isAcceptedImage(file: File) {
  const name = file.name.toLowerCase();
  return ACCEPTED.includes(file.type) || ACCEPTED_EXT.some((ext) => name.endsWith(ext));
}

export default function ImageTranslationPage() {
  const { toast, toasts } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImageTranslationResult | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [languages, setLanguages] = useState<{ input: Language | null; output: Language | null }>({ input: null, output: null });
  const [history, setHistory] = useState<ImageTranslationRecord[]>([]);
  const [showNoFunds, setShowNoFunds] = useState(false);
  const [copied, setCopied] = useState<"source" | "translation" | null>(null);
  // Background job being waited on (just uploaded, or reopened from history).
  const [jobId, setJobId] = useState<string | null>(null);
  // Only shown once a file is picked (client side), so reading storage here cannot mismatch the static HTML.
  const [makeImage, setMakeImage] = useState(
    () => typeof window === "undefined" || localStorage.getItem(MAKE_IMAGE_KEY) !== "0");
  const toggleMakeImage = (on: boolean) => {
    setMakeImage(on);
    localStorage.setItem(MAKE_IMAGE_KEY, on ? "1" : "0");
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(() => {
    fetchImageHistory().then(setHistory).catch((err) => console.error("Failed to load image history:", err));
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // Wait for the background job: check it every few seconds until it finishes.
  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const startedAt = Date.now();
    const check = async () => {
      try {
        const record = await fetchImageTranslation(jobId);
        if (stopped) return;
        if (record.status === "COMPLETED") {
          setResult(imageRecordToResult(record));
          setResultImage((img) => img || record.original_image_url || record.original_image || null);
          setStatus("done");
          setJobId(null);
          loadHistory();
          return;
        }
        if (isRunning(record.status) && record.translated_text) {
          // Text is ready; the translated picture is still being drawn. Show the text now.
          setResult(imageRecordToResult(record));
          setResultImage((img) => img || record.original_image_url || record.original_image || null);
          setStatus("done");
        }
        if (record.status === "FAILED") {
          setError(record.error_message || "Image translation failed. Please try again.");
          setStatus("error");
          setJobId(null);
          loadHistory();
          return;
        }
      } catch (err) {
        console.error("Failed to check image translation:", err);  // network blip: keep trying
      }
      if (stopped) return;
      if (Date.now() - startedAt > GIVE_UP_MS) {
        setError("This is taking longer than usual. It will appear under Recent Images when it is done.");
        setStatus("error");
        setJobId(null);
        return;
      }
      timer = setTimeout(check, POLL_MS);
    };
    timer = setTimeout(check, POLL_MS);
    return () => { stopped = true; clearTimeout(timer); };
  }, [jobId, loadHistory]);

  // Keep Recent Images fresh while any of them is still being translated.
  const historyRunning = history.slice(0, 5).some((item) => isRunning(item.status));
  useEffect(() => {
    if (!historyRunning) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") loadHistory(); }, 5000);
    return () => clearInterval(id);
  }, [historyRunning, loadHistory]);

  // Free the local preview URL when it changes or the page closes.
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const chooseFile = useCallback((picked: File | null | undefined) => {
    if (!picked) return;
    if (!isAcceptedImage(picked)) {
      setError("Unsupported image type. Use JPG, PNG, WEBP, GIF, BMP or HEIC.");
      return;
    }
    if (picked.size > MAX_SIZE_MB * 1024 * 1024) {
      setError(`Image is too large (max ${MAX_SIZE_MB} MB).`);
      return;
    }
    setError(null);
    setResult(null);
    setStatus("idle");
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
  }, []);

  // Paste a screenshot straight from the clipboard.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const item = Array.from(e.clipboardData?.items ?? []).find((i) => i.type.startsWith("image/"));
      const pasted = item?.getAsFile();
      if (pasted) {
        const ext = pasted.type.split("/")[1] || "png";
        chooseFile(new File([pasted], `pasted-image.${ext}`, { type: pasted.type }));
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [chooseFile]);

  const reset = () => {
    setJobId(null);
    setFile(null);
    setPreviewUrl(null);
    setResult(null);
    setResultImage(null);
    setStatus("idle");
    setError(null);
  };

  const handleTranslate = async () => {
    if (!file || !languages.output) return;
    if (!(await hasSufficientBalance())) {
      setShowNoFunds(true);
      return;
    }
    setStatus("processing");
    setError(null);
    try {
      const source = languages.input?.code && languages.input.code !== languages.output.code ? languages.input.code : "auto";
      const job = await startImageTranslation(file, languages.output.code, source, makeImage);
      setResultImage(previewUrl);
      setJobId(job.translation_id);
      loadHistory();
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 403) {
        setShowNoFunds(true);
        setStatus("idle");
        return;
      }
      setError(e.message);
      setStatus("error");
      loadHistory();
    }
  };

  const openFromHistory = (item: ImageTranslationRecord) => {
    setJobId(null);
    if (item.status === "FAILED") {
      setResult(null);
      setError(`This image could not be translated: ${item.error_message || "unknown error"}`);
      setStatus("error");
    } else if (isRunning(item.status)) {
      setResult(null);
      setResultImage(item.original_image_url || item.original_image || null);
      setError(null);
      setStatus("processing");
      setJobId(item.id);
    } else {
      setResult(imageRecordToResult(item));
      setResultImage(item.original_image_url || item.original_image || null);
      setError(null);
      setStatus("done");
    }
    setFile(null);
    setPreviewUrl(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const copy = async (text: string, which: "source" | "translation") => {
    if (await copyToClipboard(text)) {
      setCopied(which);
      setTimeout(() => setCopied((c) => (c === which ? null : c)), 2000);
    } else {
      toast("Your browser blocked copying. Select the text and copy it manually.");
    }
  };

  const busy = status === "processing";

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-white">Image Translation</h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Photograph a sign, menu, label or screenshot. Echo reads the text and translates it.
        </p>
      </div>

      <LanguageSwitcher onLanguageChange={(input, output) => setLanguages({ input, output })} />

      {!result && busy && !file && (
        <div className="bg-white dark:bg-gray-900 border border-[#b9ced5] dark:border-gray-700 rounded-2xl p-6 flex flex-col items-center gap-4 text-center">
          {resultImage && (
            // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL
            <img src={resultImage} alt="Image being translated" className="max-h-64 object-contain rounded-xl" />
          )}
          <p className="flex items-center gap-2 text-gray-700 dark:text-gray-200 font-medium">
            <Loader2 className="w-5 h-5 animate-spin text-orange-500" /> Reading and translating...
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400">You can leave this page. The result will be in Recent Images.</p>
        </div>
      )}

      {!result && !(busy && !file) && (
        <div className="bg-white dark:bg-gray-900 border border-[#b9ced5] dark:border-gray-700 rounded-2xl p-4 sm:p-6 space-y-4">
          {!file ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); chooseFile(e.dataTransfer.files?.[0]); }}
              className={`border-2 border-dashed rounded-xl p-8 sm:p-12 text-center transition-colors ${
                dragOver ? "border-orange-500 bg-orange-50 dark:bg-orange-900/20" : "border-gray-300 dark:border-gray-600"
              }`}
            >
              <ImageIcon className="w-12 h-12 mx-auto text-orange-500 mb-4" />
              <p className="font-medium text-gray-800 dark:text-white">Drop an image here, paste one (Ctrl/Cmd+V), or choose a file</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">JPG, PNG, WEBP, GIF, BMP or HEIC · up to {MAX_SIZE_MB} MB</p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center mt-6">
                <button type="button" onClick={() => fileInput.current?.click()}
                  className="flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-6 py-3 rounded-full font-semibold transition">
                  <Upload size={18} /> Choose image
                </button>
                <button type="button" onClick={() => cameraInput.current?.click()}
                  className="sm:hidden flex items-center justify-center gap-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 px-6 py-3 rounded-full font-semibold transition">
                  <Camera size={18} /> Take photo
                </button>
              </div>
              <input ref={fileInput} type="file" accept={[...ACCEPTED, ...ACCEPTED_EXT].join(",")} className="hidden"
                onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} />
              <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                <img src={previewUrl ?? ""} alt="Selected image" className="max-h-96 object-contain" />
                <button type="button" onClick={reset} disabled={busy} title="Remove image"
                  className="absolute top-3 right-3 bg-black/60 hover:bg-black/80 text-white rounded-full p-1.5">
                  <X size={16} />
                </button>
              </div>
              <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB</p>
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input type="checkbox" checked={makeImage} disabled={busy}
                  onChange={(e) => toggleMakeImage(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-orange-500" />
                <span className="text-sm">
                  <span className="font-medium text-gray-800 dark:text-white flex items-center gap-1">
                    <Wand2 size={14} className="text-orange-500" /> Also create the translated image
                  </span>
                  <span className="block text-gray-500 dark:text-gray-400">
                    Redraws the picture with the translated text, keeping the design. Takes about 15–30 seconds and is billed separately.
                  </span>
                </span>
              </label>
              <button type="button" onClick={handleTranslate} disabled={busy || !languages.output}
                className="w-full flex items-center justify-center gap-2 bg-orange-500 hover:bg-orange-600 disabled:bg-gray-400 text-white py-3 rounded-full font-semibold transition">
                {busy ? <><Loader2 className="w-5 h-5 animate-spin" /> Reading and translating... you can leave this page</>
                      : <><ScanText className="w-5 h-5" /> Translate image{languages.output ? ` to ${languages.output.name}` : ""}</>}
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-600 dark:text-red-400 rounded-xl px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {result && status === "done" && (
        <div className="bg-white dark:bg-gray-900 border border-[#b9ced5] dark:border-gray-700 rounded-2xl p-4 sm:p-6 space-y-6">
          {result.translated_image_status && result.translated_image_status !== "none" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <figure className="space-y-2">
                  <figcaption className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">Original</figcaption>
                  <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex justify-center min-h-48">
                    {resultImage
                      // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL or local blob
                      ? <img src={resultImage} alt="Original" className="max-h-[32rem] w-full object-contain" />
                      : <ImageIcon className="w-10 h-10 m-auto text-gray-400" />}
                  </div>
                </figure>
                <figure className="space-y-2">
                  <figcaption className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    <span>Translated ({languages.output?.name || result.target_language})</span>
                    {result.translated_image_url && (
                      <button type="button" onClick={() => downloadImage(result.translated_image_url!, `${result.title || "echo-image"}-${result.target_language}`)}
                        className="flex items-center gap-1 normal-case tracking-normal font-medium text-orange-600 hover:text-orange-700 dark:text-orange-400">
                        <Download size={14} /> Download
                      </button>
                    )}
                  </figcaption>
                  <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex justify-center items-center min-h-48">
                    {result.translated_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL
                      <img src={result.translated_image_url} alt={`Translated into ${result.target_language}`} className="max-h-[32rem] w-full object-contain" />
                    ) : isDrawing(result.translated_image_status) ? (
                      <p className="flex flex-col items-center gap-2 p-8 text-sm text-gray-500 dark:text-gray-400 text-center">
                        <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
                        Drawing the translated image... the text is ready below.
                      </p>
                    ) : (
                      <p className="p-8 text-sm text-amber-700 dark:text-amber-400 text-center">
                        {result.translated_image_error || "The translated image is not available."}
                      </p>
                    )}
                  </div>
                </figure>
              </div>
              {result.translated_image_url && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  AI-drawn: check names, numbers and small print before sharing.
                </p>
              )}
            </div>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {resultImage && (!result.translated_image_status || result.translated_image_status === "none") && (
              <div className="rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-800 flex items-start justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 URL or local blob */}
                <img src={resultImage} alt={result.title || "Translated image"} className="max-h-80 w-full object-contain" />
              </div>
            )}
            <div className={`${resultImage && (!result.translated_image_status || result.translated_image_status === "none") ? "lg:col-span-2" : "lg:col-span-3"} space-y-4`}>
              <TextPanel
                label={`Text in the image (${result.original_language || "auto"})`}
                text={result.ocr_text}
                copied={copied === "source"}
                onCopy={() => copy(result.ocr_text, "source")}
              />
              <TextPanel
                label={`Translation (${languages.output?.name || result.target_language})`}
                text={result.translated_text}
                copied={copied === "translation"}
                onCopy={() => copy(result.translated_text, "translation")}
                highlight
              />
              {result.total_processing_time !== undefined && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {result.total_processing_time.toFixed(1)}s
                  {result.cost && Number(result.cost) > 0 ? ` · ${Number(result.cost)} ${result.currency === "USD" ? "USD" : "credits"}` : ""}
                </p>
              )}
            </div>
          </div>
          <button type="button" onClick={reset}
            className="flex items-center justify-center gap-2 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 px-6 py-3 rounded-full font-semibold transition">
            <ImageIcon size={18} /> Translate another image
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-[#b9ced5] dark:border-gray-700 p-4 sm:p-6">
        <h3 className="text-xl font-semibold text-gray-800 dark:text-white mb-4">Recent Images</h3>
        {history.length === 0 ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            <Clock className="w-12 h-12 mx-auto mb-4 text-gray-300 dark:text-gray-600" />
            <p>No image translations yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.slice(0, 5).map((item) => (
              <button key={item.id} type="button" onClick={() => openFromHistory(item)}
                className="w-full text-left flex items-center gap-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 hover:border-orange-500 dark:hover:border-orange-500 transition-colors">
                <div className="w-14 h-14 rounded-lg bg-white dark:bg-gray-700 overflow-hidden shrink-0 flex items-center justify-center">
                  {item.translated_image_url || item.original_image_url || item.original_image
                    // eslint-disable-next-line @next/next/no-img-element -- signed S3 URL
                    ? <img src={(item.translated_image_url || item.original_image_url || item.original_image)!} alt="" className="w-full h-full object-cover" />
                    : <ImageIcon className="w-6 h-6 text-orange-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-gray-800 dark:text-white truncate">
                    {item.translated_text || item.title || "Image translation"}
                  </p>
                  <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mt-1">
                    <span>{item.original_language}</span><ArrowRight className="w-3 h-3" /><span>{item.target_language}</span>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium shrink-0 ${
                  item.status === "COMPLETED" ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400"
                    : item.status === "FAILED" ? "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400"
                    : "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400"}`}>
                  {isRunning(item.status) ? "TRANSLATING" : item.status}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <NoFundsModal isOpen={showNoFunds} onClose={() => setShowNoFunds(false)} />

      <div className="fixed top-4 right-4 space-y-2 z-50">
        {toasts.map((message, index) => (
          <div key={index} className="bg-green-500 text-white px-4 py-2 rounded-lg shadow-lg animate-fade-in">{message}</div>
        ))}
      </div>
    </div>
  );
}

function TextPanel({ label, text, copied, onCopy, highlight }: {
  label: string; text: string; copied: boolean; onCopy: () => void; highlight?: boolean;
}) {
  return (
    <div className={`rounded-xl p-4 border ${highlight
      ? "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800"
      : "bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700"}`}>
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</p>
        {text && (
          <button type="button" onClick={onCopy} className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800 dark:hover:text-white">
            {copied ? <><Check size={14} className="text-green-500" /> Copied</> : <><Copy size={14} /> Copy</>}
          </button>
        )}
      </div>
      <p className="text-gray-800 dark:text-gray-100 whitespace-pre-wrap leading-relaxed">{text || "—"}</p>
    </div>
  );
}
