import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import type { StoryPart } from "@/lib/simple/schemas";
import { formatMmSs } from "@/lib/simple/session-timer";
import {
  appendTranscript,
  classifyRecognitionError,
  getRecognitionConstructor,
  type SpeechRecognitionLike,
} from "@/lib/speech";

const TARGET_SPEAKING_SEC = 300; // 5:00 circular timer
const RING_RADIUS = 72;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface StageStep8FreeSpeakingProps {
  story: StoryPart;
  targetWords: readonly string[];
  initialTranscript: string;
  initialElapsedSec: number;
  sessionPaused?: boolean;
  onFinishSpeaking: (transcript: string, elapsedSec: number) => void;
}

export function StageStep8FreeSpeaking({
  story,
  targetWords,
  initialTranscript,
  initialElapsedSec,
  sessionPaused = false,
  onFinishSpeaking,
}: StageStep8FreeSpeakingProps) {
  const [elapsedSec, setElapsedSec] = useState(
    Math.min(TARGET_SPEAKING_SEC, Math.max(0, initialElapsedSec)),
  );
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState(initialTranscript);
  const [sttNotice, setSttNotice] = useState<string | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);

  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const listeningRef = useRef(false);
  listeningRef.current = listening;

  const focusWords = useMemo(
    () =>
      (targetWords.length > 0 ? targetWords : story.sentences.flatMap((s) => s.newWords)).slice(
        0,
        6,
      ),
    [targetWords, story.sentences],
  );

  // 1-second active speaking timer + auto-stop at 5:00
  useEffect(() => {
    if (!listening) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= TARGET_SPEAKING_SEC) {
          setListening(false);
          try {
            recRef.current?.stop();
          } catch {
            // ignore
          }
          return TARGET_SPEAKING_SEC;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [listening]);

  // Auto-submit when timer reaches 5:00
  useEffect(() => {
    if (elapsedSec >= TARGET_SPEAKING_SEC) {
      onFinishSpeaking(transcript, elapsedSec);
    }
  }, [elapsedSec, transcript, onFinishSpeaking]);

  // Pause speaking timer & mic whenever session pauses (manual, hidden tab, or 30s idle)
  useEffect(() => {
    if (sessionPaused && listeningRef.current) {
      setListening(false);
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
    }
  }, [sessionPaused]);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const stopMic = () => {
    setListening(false);
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
  };

  const toggleMic = () => {
    if (listening) {
      stopMic();
      return;
    }

    const Ctor = getRecognitionConstructor();
    if (!Ctor) {
      setSttNotice("Voice recognition unavailable in this browser. Type your spoken notes below.");
      setShowTextFallback(true);
      setListening(true); // Timer still runs for self-paced speaking!
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = "en-US";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onstart = () => {
        setListening(true);
        setSttNotice(null);
      };
      rec.onresult = (evt) => {
        let finalAdd = "";
        for (let i = evt.resultIndex; i < evt.results.length; i++) {
          const row = evt.results[i];
          if (row?.isFinal && row[0]?.transcript) {
            finalAdd = appendTranscript(finalAdd, row[0].transcript);
          }
        }
        if (finalAdd) {
          setTranscript((prev) => appendTranscript(prev, finalAdd));
        }
      };
      rec.onerror = (e) => {
        const issue = classifyRecognitionError(e.error);
        if (issue.fatal) {
          setSttNotice(issue.message);
          setShowTextFallback(true);
        }
      };
      rec.onend = () => {
        if (listeningRef.current) {
          // Allow user-paced pause on abrupt browser stop
          setListening(false);
        }
      };
      recRef.current = rec;
      rec.start();
    } catch {
      setShowTextFallback(true);
      setListening(true);
    }
  };

  const ratio = Math.min(1, elapsedSec / TARGET_SPEAKING_SEC);
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - ratio);

  return (
    <div className="dh-fade-up grid gap-6 lg:grid-cols-[1.45fr_260px] lg:items-center">
      <div className="flex flex-col items-center space-y-5 text-center">
        <p className="max-w-lg text-sm font-semibold text-[#a8a2a3]">{story.speakingPrompt}</p>

        {/* Circular SVG 5:00 Ring + Green Mic Button */}
        <div className="relative flex size-[172px] items-center justify-center">
          <svg className="size-full -rotate-90" viewBox="0 0 164 164" aria-hidden="true">
            <circle cx="82" cy="82" r={RING_RADIUS} fill="none" stroke="#231f21" strokeWidth="6" />
            <circle
              cx="82"
              cy="82"
              r={RING_RADIUS}
              fill="none"
              stroke="#2fd37a"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeDashoffset}
              className="dh-ring-stroke"
            />
          </svg>

          <button
            type="button"
            onClick={toggleMic}
            aria-pressed={listening}
            aria-label={listening ? "Pause microphone" : "Start speaking"}
            className={`absolute flex size-[124px] items-center justify-center rounded-full bg-[#2fd37a] text-[#072213] shadow-xl transition-transform hover:scale-[1.02] ${
              listening ? "dh-mic-pulse" : ""
            }`}
          >
            {listening ? (
              <Mic className="size-10" aria-hidden="true" />
            ) : (
              <MicOff className="size-10 opacity-80" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="space-y-1">
          <p className="dh-simple-tabular text-3xl font-extrabold text-[#f4f1f0]">
            {formatMmSs(elapsedSec)}
          </p>
          <p className="text-xs text-[#a8a2a3]">
            Tap the circle to pause. It stops by itself at 5:00.
          </p>
        </div>

        {sttNotice && <p className="max-w-md text-xs text-[#ffb454]">{sttNotice}</p>}

        {/* Live Transcript Pill or Text Fallback */}
        {showTextFallback ? (
          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Speak aloud and optionally jot/paste what you said here..."
            className="w-full max-w-lg rounded-[14px] border border-[#2b2728] bg-[#1b1819] p-3.5 text-sm text-[#f4f1f0] focus:border-[#2fd37a] focus:outline-none"
          />
        ) : (
          <div className="dh-simple-card flex min-h-[56px] w-full max-w-lg items-center justify-between gap-3 px-4 py-3 text-left text-sm text-[#f4f1f0]">
            <span className={transcript ? "text-[#f4f1f0]" : "text-[#5d5658]"}>
              {transcript || "Your live speech transcript appears here..."}
            </span>
            <button
              type="button"
              onClick={() => setShowTextFallback(true)}
              className="shrink-0 text-xs font-semibold text-[#a8a2a3] underline"
            >
              Type instead
            </button>
          </div>
        )}

        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              stopMic();
              onFinishSpeaking(transcript, Math.max(elapsedSec, 15));
            }}
            className="dh-simple-btn dh-simple-btn-primary"
          >
            Finish speaking & view analysis
          </button>
        </div>
      </div>

      {/* Right New Words Checklist */}
      <aside className="dh-simple-card space-y-2.5 p-4">
        <p className="text-sm font-bold text-[#f4f1f0]">New words</p>
        {focusWords.map((w) => {
          const used = new RegExp(`\\b${w.toLowerCase()}\\b`, "i").test(transcript);
          return (
            <div
              key={w}
              className={`rounded-[12px] border px-3.5 py-2.5 text-xs font-bold ${
                used
                  ? "border-[#2fd37a] bg-[#2fd37a] text-[#072213]"
                  : "border-[#2b2728] bg-[#0f0d0e] text-[#f4f1f0]"
              }`}
            >
              {w}
            </div>
          );
        })}
      </aside>
    </div>
  );
}
