import { resolveMediaUrl } from "@/lib/simple/data";

/**
 * Reusable small Audio element pool (max 3 elements) + browser speechSynthesis TTS fallback.
 * Never creates a new Audio instance per sentence and never blocks navigation on slow audio.
 */
class SimpleAudioPool {
  private pool: HTMLAudioElement[] = [];
  private activeEl: HTMLAudioElement | null = null;
  private preloadedUrls = new Set<string>();
  private synthTimer: ReturnType<typeof setInterval> | null = null;

  private acquire(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") return null;
    if (this.pool.length < 3) {
      const el = new Audio();
      el.preload = "auto";
      this.pool.push(el);
      return el;
    }
    const idle = this.pool.find((a) => a !== this.activeEl) ?? this.pool[0]!;
    idle.pause();
    return idle;
  }

  preload(rawUrl: string | null | undefined): void {
    const url = resolveMediaUrl(rawUrl);
    if (!url || this.preloadedUrls.has(url)) return;
    if (typeof window === "undefined" || typeof Audio === "undefined") return;
    this.preloadedUrls.add(url);
    const el = this.pool.find((a) => a !== this.activeEl && a.paused) ?? this.acquire();
    if (!el) return;
    el.src = url;
    el.load();
  }

  stop(): void {
    if (this.activeEl) {
      this.activeEl.pause();
      this.activeEl.onended = null;
      this.activeEl.ontimeupdate = null;
    }
    if (this.synthTimer !== null) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  speakText(text: string, rate = 1, onEnded?: () => void): void {
    this.stop();
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onEnded?.();
      return;
    }
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = rate;
      u.onend = () => onEnded?.();
      u.onerror = () => onEnded?.();
      window.speechSynthesis.speak(u);
    } catch {
      onEnded?.();
    }
  }

  async playTrack(input: {
    rawUrl: string | null | undefined;
    fallbackText?: string;
    rate?: number;
    startMs?: number;
    onTimeMs?: (ms: number) => void;
    onEnded?: () => void;
    onFallbackTts?: () => void;
  }): Promise<void> {
    this.stop();
    const rate = input.rate ?? 1;
    const url = resolveMediaUrl(input.rawUrl);
    const el = url ? this.acquire() : null;

    if (url && el) {
      try {
        el.src = url;
        el.playbackRate = rate;
        if (input.startMs && input.startMs > 0) {
          el.currentTime = input.startMs / 1000;
        }
        el.ontimeupdate = () => {
          input.onTimeMs?.(Math.round(el.currentTime * 1000));
        };
        el.onended = () => {
          input.onEnded?.();
        };
        this.activeEl = el;
        await el.play();
        return;
      } catch {
        // Fall through cleanly to TTS fallback when local media file isn't mounted
      }
    }

    input.onFallbackTts?.();
    if (input.fallbackText) {
      const words = input.fallbackText.split(/\s+/).length;
      const estimatedMs = Math.max(2500, Math.round((words / (2.4 * rate)) * 1000));
      const startedAt = performance.now();
      this.synthTimer = setInterval(() => {
        const elapsed = performance.now() - startedAt;
        input.onTimeMs?.(Math.min(estimatedMs, elapsed));
        if (elapsed >= estimatedMs && this.synthTimer !== null) {
          clearInterval(this.synthTimer);
          this.synthTimer = null;
        }
      }, 150);
      this.speakText(input.fallbackText, rate, () => {
        if (this.synthTimer !== null) {
          clearInterval(this.synthTimer);
          this.synthTimer = null;
        }
        input.onEnded?.();
      });
    } else {
      input.onEnded?.();
    }
  }
}

export const simpleAudioPool = new SimpleAudioPool();
