import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import type { StoryPart } from "@/lib/simple/schemas";
import { simpleAudioPool } from "@/lib/simple/audio-pool";
import { findSentenceIndexAtMs, resolveSentenceTimings } from "@/lib/simple/subtitle-timing";
import { PageNavigator } from "@/components/simple/PageNavigator";
import { formatMmSs } from "@/lib/simple/session-timer";

interface StageStep2SubtitlesProps {
  story: StoryPart;
  audioSpeed: 0.75 | 1 | 1.25;
  showVerifiedArabic: boolean;
  reduceMotion: boolean;
  showDevMetrics: boolean;
  sessionPaused?: boolean;
  onChangeSpeed: (speed: 0.75 | 1 | 1.25) => void;
  onCompleteStep: () => void;
}

export function StageStep2Subtitles({
  story,
  audioSpeed,
  showVerifiedArabic,
  reduceMotion,
  showDevMetrics,
  sessionPaused = false,
  onChangeSpeed,
  onCompleteStep,
}: StageStep2SubtitlesProps) {
  const [subtitleMode, setSubtitleMode] = useState<"en" | "en_ar">(
    showVerifiedArabic ? "en_ar" : "en",
  );
  const [playing, setPlaying] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);

  const timedSentences = useMemo(
    () => resolveSentenceTimings(story.sentences, story.durationSec),
    [story.sentences, story.durationSec],
  );

  useEffect(() => {
    return () => {
      simpleAudioPool.stop();
    };
  }, []);

  useEffect(() => {
    if (sessionPaused && playing) {
      simpleAudioPool.stop();
      setPlaying(false);
    }
  }, [sessionPaused, playing]);

  const playFromSentence = async (idx: number) => {
    const row = timedSentences[idx];
    if (!row) return;
    setActiveSentenceIdx(idx);
    setPlaying(true);

    if (story.audioUrl) {
      await simpleAudioPool.playTrack({
        rawUrl: story.audioUrl,
        fallbackText: row.text,
        rate: audioSpeed,
        startMs: row.resolvedStartMs,
        onTimeMs: (ms) => {
          setElapsedMs(ms);
          const nextIdx = findSentenceIndexAtMs(timedSentences, ms);
          if (nextIdx !== idx) {
            setActiveSentenceIdx(nextIdx);
          }
        },
        onEnded: () => setPlaying(false),
      });
    } else {
      await simpleAudioPool.playTrack({
        rawUrl: null,
        fallbackText: row.text,
        rate: audioSpeed,
        onTimeMs: (ms) => setElapsedMs(row.resolvedStartMs + ms),
        onEnded: () => setPlaying(false),
      });
    }
  };

  const togglePlay = () => {
    if (playing) {
      simpleAudioPool.stop();
      setPlaying(false);
    } else {
      void playFromSentence(activeSentenceIdx);
    }
  };

  return (
    <div className="dh-fade-up flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setSubtitleMode((m) => (m === "en" ? "en_ar" : "en"))}
          className="dh-simple-btn dh-simple-btn-surface h-10 px-4 text-xs"
        >
          Subtitles: {subtitleMode === "en_ar" ? "EN + AR" : "EN"}
        </button>
        <button
          type="button"
          onClick={() => {
            const nextRate = audioSpeed === 0.75 ? 1 : audioSpeed === 1 ? 1.25 : 0.75;
            onChangeSpeed(nextRate);
          }}
          className="dh-simple-btn dh-simple-btn-surface h-10 px-4 text-xs"
        >
          {audioSpeed}x
        </button>
      </div>

      <div className="min-h-[340px] flex-1">
        <PageNavigator
          totalPages={timedSentences.length}
          initialIndex={activeSentenceIdx}
          syncToIndex={activeSentenceIdx}
          autoAdvanceEnabled={false}
          reduceMotion={reduceMotion}
          showDevMetrics={showDevMetrics}
          nextLabel="Next sentence"
          onPageChange={(idx) => {
            setActiveSentenceIdx(idx);
            const row = timedSentences[idx];
            if (row) setElapsedMs(row.resolvedStartMs);
            if (playing) {
              void playFromSentence(idx);
            }
          }}
          onCompleteStageRequest={() => {
            simpleAudioPool.stop();
            onCompleteStep();
          }}
          renderPage={(pageIdx) => {
            const prev = pageIdx > 0 ? timedSentences[pageIdx - 1] : null;
            const current = timedSentences[pageIdx];
            const next = pageIdx < timedSentences.length - 1 ? timedSentences[pageIdx + 1] : null;

            return (
              <div className="flex flex-col justify-between gap-6 py-4">
                <div className="space-y-4">
                  {prev && (
                    <p className="text-xl font-bold leading-snug text-[#5d5658] sm:text-2xl">
                      {prev.text}
                    </p>
                  )}

                  {current && (
                    <p className="inline-block border-b-2 border-[#2fd37a] pb-1.5 text-2xl font-extrabold leading-tight text-[#f4f1f0] sm:text-3xl">
                      {current.text}
                    </p>
                  )}

                  {next && (
                    <p className="text-xl font-bold leading-snug text-[#5d5658] sm:text-2xl">
                      {next.text}
                    </p>
                  )}

                  {subtitleMode === "en_ar" && current?.arabic ? (
                    <p dir="rtl" className="dh-ar pt-3 text-lg font-medium text-[#2fd37a]">
                      {current.arabic}
                    </p>
                  ) : subtitleMode === "en_ar" ? (
                    <p className="pt-3 text-xs text-[#a8a2a3]">
                      Arabic line appears only when verified
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={playing ? "Pause" : "Play sentence"}
                    aria-pressed={playing}
                    className="dh-simple-btn dh-simple-btn-primary px-5"
                  >
                    {playing ? (
                      <Pause className="size-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="size-4 fill-current" aria-hidden="true" />
                    )}
                    <span>{playing ? "Pause" : "Play sentence"}</span>
                  </button>

                  <span className="dh-simple-tabular rounded-full border border-[#2b2728] bg-[#1b1819] px-4 py-2 text-xs font-semibold text-[#f4f1f0]">
                    {formatMmSs(elapsedMs / 1000)} / {formatMmSs(story.durationSec)} · {pageIdx + 1}{" "}
                    of {timedSentences.length}
                  </span>
                </div>
              </div>
            );
          }}
        />
      </div>
    </div>
  );
}
