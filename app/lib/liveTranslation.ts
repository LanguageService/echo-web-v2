// Client for the backend's streaming speech translation socket (ws/live-translate/).
//
// Sends microphone audio as 16 kHz PCM16 binary frames and plays back the translated
// speech (24 kHz PCM16) as it arrives. Transcripts and status come as JSON events.

export type LiveEngine = "live" | "turn";

export type LiveStatus =
  | "idle"
  | "connecting"
  | "listening"
  | "stopping"
  | "closed"
  | "error";

export interface LiveSummary {
  translation_id: string | null;
  original_text: string;
  translated_text: string;
  seconds: number;
  units_charged: number;
}

export interface LiveCallbacks {
  onStatus?: (status: LiveStatus) => void;
  onReady?: (info: { engine: LiveEngine; session_id: string; max_seconds: number }) => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onTurnComplete?: () => void;
  onSpeaking?: (speaking: boolean) => void;
  onLevel?: (level: number) => void; // mic level 0..1, for a meter
  onError?: (error: { code?: string; message: string }) => void;
  onSummary?: (summary: LiveSummary) => void;
}

export interface LiveOptions {
  source: string;
  target: string;
  engine?: LiveEngine; // omit to let the server choose per language
  voice?: string;
  /** Don't send the mic while translated audio plays, so speakers aren't re-translated. */
  halfDuplex?: boolean;
}

const OUTPUT_RATE = 24000;

export function liveTranslateUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_BASE_URL;
  const base =
    explicit ||
    (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1")
      .replace(/\/api\/v1\/?$/, "")
      .replace(/^http/, "ws");
  return `${base.replace(/\/$/, "")}/ws/live-translate/`;
}

export class LiveTranslationSession {
  private ws: WebSocket | null = null;
  private micStream: MediaStream | null = null;
  private captureCtx: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private levelTimer: number | null = null;
  private playCtx: AudioContext | null = null;
  private playhead = 0;
  private playingUntil = 0;
  private outputRate = OUTPUT_RATE;
  private muted = false;
  private status: LiveStatus = "idle";

  constructor(private opts: LiveOptions, private cb: LiveCallbacks = {}) {}

  get isMuted() {
    return this.muted;
  }

  async start(token: string): Promise<void> {
    this.setStatus("connecting");
    try {
      // Ask for the mic first so a permission denial doesn't open (and bill) a session.
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.playCtx = new AudioContext();
      await this.openSocket(token);
      await this.startCapture();
      this.setStatus("listening");
    } catch (e) {
      const message =
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Microphone permission was denied."
          : e instanceof Error
            ? e.message
            : String(e);
      this.cb.onError?.({ code: "client_error", message });
      this.setStatus("error");
      this.teardown();
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  /** Tell the server the speaker paused (required for the turn engine). */
  endTurn() {
    this.sendJson({ type: "end_turn" });
  }

  /** Finish gracefully: the server saves history and replies with a summary before closing. */
  stop() {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.teardown();
      this.setStatus("closed");
      return;
    }
    this.setStatus("stopping");
    this.stopCapture();
    this.sendJson({ type: "stop" });
    // Fallback if the server never closes.
    window.setTimeout(() => this.teardown(), 8000);
  }

  private setStatus(s: LiveStatus) {
    this.status = s;
    this.cb.onStatus?.(s);
  }

  private openSocket(token: string): Promise<void> {
    const q = new URLSearchParams({ source: this.opts.source, target: this.opts.target, token });
    if (this.opts.engine) q.set("engine", this.opts.engine);
    if (this.opts.voice) q.set("voice", this.opts.voice);

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${liveTranslateUrl()}?${q.toString()}`);
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      let ready = false;

      ws.onmessage = (ev) => {
        if (typeof ev.data !== "string") {
          this.play(ev.data as ArrayBuffer);
          return;
        }
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        switch (msg.type) {
          case "ready":
            ready = true;
            this.cb.onReady?.(msg as never);
            resolve();
            break;
          case "input_transcript":
            this.cb.onInputTranscript?.(String(msg.text ?? ""));
            break;
          case "output_transcript":
            this.cb.onOutputTranscript?.(String(msg.text ?? ""));
            break;
          case "turn_complete":
            this.cb.onTurnComplete?.();
            break;
          case "audio_format":
            this.outputRate = Number(msg.sample_rate) || OUTPUT_RATE;
            break;
          case "summary":
            this.cb.onSummary?.(msg as unknown as LiveSummary);
            break;
          case "session_ending":
            if (msg.reason === "max_duration") {
              this.cb.onError?.({ code: "max_duration", message: "Maximum session length reached." });
            }
            break;
          case "error": {
            const err = { code: msg.code as string | undefined, message: String(msg.message ?? "Error") };
            this.cb.onError?.(err);
            if (!ready) reject(new Error(err.message));
            break;
          }
        }
      };

      ws.onerror = () => {
        if (!ready) reject(new Error("Could not connect to the translation server."));
      };

      ws.onclose = (ev) => {
        if (!ready) {
          const reasons: Record<number, string> = {
            4401: "Your session has expired. Please sign in again.",
            4402: "Your wallet balance is empty. Please top up to continue.",
            4403: "This site is not allowed to use live translation.",
          };
          reject(new Error(reasons[ev.code] || "Connection closed before the session started."));
        }
        this.teardown();
        if (this.status !== "error") this.setStatus("closed");
      };
    });
  }

  private async startCapture() {
    const ctx = new AudioContext();
    this.captureCtx = ctx;
    await ctx.audioWorklet.addModule("/worklets/pcm-capture.js");
    const src = ctx.createMediaStreamSource(this.micStream!);
    const node = new AudioWorkletNode(ctx, "pcm-capture");
    this.worklet = node;

    node.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const silent =
        this.muted || (this.opts.halfDuplex !== false && this.playCtx && this.playCtx.currentTime < this.playingUntil);
      // Keep sending (silence) while muted so the stream timing stays continuous.
      this.ws.send(silent ? new ArrayBuffer(ev.data.byteLength) : ev.data);
    };
    src.connect(node);
    // Worklets only run when connected to the graph; route through a muted gain.
    const sink = ctx.createGain();
    sink.gain.value = 0;
    node.connect(sink).connect(ctx.destination);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    this.analyser = analyser;
    const buf = new Uint8Array(analyser.fftSize);
    this.levelTimer = window.setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      this.cb.onLevel?.(this.muted ? 0 : peak / 128);
    }, 100);
  }

  private play(data: ArrayBuffer) {
    const ctx = this.playCtx;
    if (!ctx || data.byteLength < 2) return;
    if (ctx.state === "suspended") void ctx.resume();
    const pcm = new Int16Array(data, 0, Math.floor(data.byteLength / 2));
    const buffer = ctx.createBuffer(1, pcm.length, this.outputRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 0x8000;
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime + 0.05, this.playhead);
    node.start(startAt);
    this.playhead = startAt + buffer.duration;
    // Half-duplex window: also ignore ~300 ms of room echo after playback ends.
    this.playingUntil = this.playhead + 0.3;
    this.cb.onSpeaking?.(true);
    node.onended = () => {
      if (ctx.currentTime >= this.playhead - 0.01) this.cb.onSpeaking?.(false);
    };
  }

  private sendJson(payload: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
  }

  private stopCapture() {
    if (this.levelTimer) window.clearInterval(this.levelTimer);
    this.levelTimer = null;
    this.worklet?.disconnect();
    this.worklet = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    void this.captureCtx?.close();
    this.captureCtx = null;
    this.cb.onLevel?.(0);
  }

  private teardown() {
    this.stopCapture();
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) this.ws.close();
    this.ws = null;
    // Let queued translated audio finish before closing the output context.
    const ctx = this.playCtx;
    this.playCtx = null;
    if (ctx) {
      const remaining = Math.max(0, this.playhead - ctx.currentTime);
      window.setTimeout(() => void ctx.close(), remaining * 1000 + 200);
    }
  }
}
