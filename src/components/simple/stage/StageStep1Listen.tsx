import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, SlidersHorizontal } from "lucide-react";
import type { StoryPart } from "@/lib/simple/schemas";
import { simpleAudioPool } from "@/lib/simple/audio-pool";
import { resolveMediaUrl } from "@/lib/simple/data";
import { formatMmSs } from "@/lib/simple/session-timer";

interface StageStep1ListenProps {
  story: StoryPart;
  audioSpeed: 0.75 | 1 | 1.25;
  sessionPaused?: boolean;
  onChangeSpeed: (speed: 0.75 | 1 | 1.25) => void;
  onCompleteStep: () => void;
}

const WAVE_HEIGHTS = [
  24, 42, 32, 60, 48, 72, 36, 64, 52, 84, 46, 68, 38, 76, 54, 62, 34, 70, 48, 56, 30, 62, 44, 50,
  28, 54, 38, 46, 26, 40,
];

export function StageStep1Listen({
  story,
  audioSpeed,
  sessionPaused = false,
  onChangeSpeed,
  onCompleteStep,
}: StageStep1ListenProps) {
  const [playing, setPlaying] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [showSettings, setShowSettings] = useState(false);

  const durationMs = Math.max(1000, story.durationSec * 1000);
  const progressRatio = Math.min(1, elapsedMs / durationMs);
  const fullText = story.sentences.map((s) => s.text).join(" ");
  const coverSrc = resolveMediaUrl(story.coverUrl);

  useEffect(() => {
    simpleAudioPool.preload(story.audioUrl);
    return () => {
      simpleAudioPool.stop();
    };
  }, [story.audioUrl]);

  useEffect(() => {
    if (sessionPaused && playing) {
      simpleAudioPool.stop();
      setPlaying(false);
    }
  }, [sessionPaused, playing]);

  const startPlayback = async (restart = false) => {
    const fromMs = restart ? 0 : elapsedMs;
    if (restart) setElapsedMs(0);
    setPlaying(true);
    await simpleAudioPool.playTrack({
      rawUrl: story.audioUrl,
      fallbackText: fullText,
      rate: audioSpeed,
      startMs: fromMs,
      onTimeMs: (ms) => setElapsedMs(ms),
      onEnded: () => setPlaying(false),
    });
  };

  const togglePlay = () => {
    if (playing) {
      simpleAudioPool.stop();
      setPlaying(false);
    } else {
      void startPlayback(false);
    }
  };

  return (
    <div className="dh-fade-up grid gap-6 lg:grid-cols-[240px_1fr] lg:items-center">
      {/* Story Cover Card (catalog image when available, CSS fallback otherwise) */}
      <div className="relative hidden overflow-hidden rounded-[24px] bg-[#164a41] p-6 lg:flex lg:min-h-[380px] lg:flex-col lg:justify-between">
        {coverSrc ? (
          <>
            <img
              src={coverSrc}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(15, 13, 14, 0.25), rgba(15, 13, 14, 0.82))",
              }}
            />
          </>
        ) : (
          <>
            <div className="mx-auto mt-6 size-20 rounded-full bg-[#ffb454]" aria-hidden="true" />
            <div className="-mx-6 -mb-6 h-36 rounded-t-full bg-[#217a65]/80" aria-hidden="true" />
          </>
        )}
        <p className="relative z-10 mt-auto pt-4 text-lg font-extrabold text-[#f4f1f0]">
          {story.title}
        </p>
      </div>

      {/* Main Audio Focus */}
      <div className="relative flex flex-col justify-between gap-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-[#2b2728] bg-[#1b1819] px-3 py-1 text-xs font-semibold text-[#a8a2a3]">
            Step A · Just listen
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void startPlayback(true)}
              className="dh-simple-btn dh-simple-btn-surface h-9 px-3 text-xs"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Replay</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              className="dh-simple-btn dh-simple-btn-surface h-9 px-3 text-xs"
              aria-expanded={showSettings}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        <div className="py-4 text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-[#f4f1f0] sm:text-3xl">
            Listen to the whole story
          </h2>
          <p className="mt-1.5 text-sm text-[#a8a2a3]">
            The text is hidden on purpose. Just listen.
          </p>

          {/* Waveform Visual */}
          <div
            className="mx-auto my-8 flex h-20 max-w-md items-center justify-center gap-1.5"
            aria-hidden="true"
          >
            {WAVE_HEIGHTS.map((h, i) => {
              const filled = i / WAVE_HEIGHTS.length <= progressRatio;
              return (
                <span
                  key={i}
                  className="w-1.5 rounded-full transition-colors duration-200"
                  style={{
                    height: `${h}%`,
                    backgroundColor: filled ? "var(--dh-green)" : "#332e30",
                  }}
                />
              );
            })}
          </div>

          {/* Center Controls */}
          <div className="flex items-center justify-center gap-6">
            <span className="dh-simple-tabular text-sm font-semibold text-[#a8a2a3]">
              {formatMmSs(elapsedMs / 1000)}
            </span>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause audio" : "Play story audio"}
              aria-pressed={playing}
              className={`flex size-[72px] items-center justify-center rounded-full bg-[#2fd37a] text-[#072213] shadow-lg transition-transform hover:scale-[1.03] active:scale-[0.98] ${
                playing ? "dh-mic-pulse" : ""
              }`}
            >
              {playing ? (
                <Pause className="size-7 fill-current" aria-hidden="true" />
              ) : (
                <Play className="ml-0.5 size-7 fill-current" aria-hidden="true" />
              )}
            </button>

            <span className="dh-simple-tabular text-sm font-semibold text-[#a8a2a3]">
              {formatMmSs(story.durationSec)}
            </span>
          </div>

          {/* Speed Pills */}
          <div className="mt-6 flex items-center justify-center gap-2">
            {([0.75, 1, 1.25] as const).map((rate) => (
              <button
                key={rate}
                type="button"
                data-active={audioSpeed === rate}
                onClick={() => onChangeSpeed(rate)}
                className="dh-simple-pill min-h-[38px] px-4 text-xs"
              >
                {rate}x
              </button>
            ))}
          </div>
        </div>

        {showSettings && (
          <div className="dh-simple-card dh-fade-up flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
            <span className="font-semibold text-[#f4f1f0]">Playback speed</span>
            <div className="flex gap-2">
              {([0.75, 1, 1.25] as const).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  data-active={audioSpeed === rate}
                  onClick={() => onChangeSpeed(rate)}
                  className="dh-simple-pill min-h-[34px] px-3 text-xs"
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => void startPlayback(true)}
            className="dh-simple-btn dh-simple-btn-surface"
          >
            Listen again
          </button>
          <button
            type="button"
            onClick={() => {
              simpleAudioPool.stop();
              onCompleteStep();
            }}
            className="dh-simple-btn dh-simple-btn-primary"
          >
            Start
          </button>
        </div>
      </div>
    </div>
  );
}
