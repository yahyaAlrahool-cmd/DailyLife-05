import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Mic, Volume2 } from "lucide-react";
import type { MyWordRecord, OxfordWord, StoryPart, Word350Entry } from "@/lib/simple/schemas";
import { PageNavigator } from "@/components/simple/PageNavigator";
import { simpleAudioPool } from "@/lib/simple/audio-pool";
import {
  evaluateTypingInput,
  scoreSpokenWordMatch,
  splitSyllablesHint,
} from "@/lib/simple/typing-matcher";
import { createMyWordRecord } from "@/lib/simple/word-bank";
import { getRecognitionConstructor, type SpeechRecognitionLike } from "@/lib/speech";

interface StageStep4PracticeWordsProps {
  story: StoryPart;
  pickedWords: string[];
  words350: readonly Word350Entry[];
  oxford: readonly OxfordWord[];
  existingMyWords: readonly MyWordRecord[];
  showVerifiedArabic: boolean;
  autoAdvanceEnabled?: boolean;
  reduceMotion: boolean;
  showDevMetrics: boolean;
  onSaveWord: (record: MyWordRecord) => Promise<unknown>;
  onMarkPracticed: (word: string) => void;
  onCompleteStep: () => void;
}

export function StageStep4PracticeWords({
  story,
  pickedWords,
  words350,
  oxford,
  existingMyWords,
  showVerifiedArabic,
  autoAdvanceEnabled = true,
  reduceMotion,
  showDevMetrics,
  onSaveWord,
  onMarkPracticed,
  onCompleteStep,
}: StageStep4PracticeWordsProps) {
  const wordsList = useMemo(() => {
    if (pickedWords.length > 0) return pickedWords;
    // Fallback to sentence newWords if learner skipped picking manually
    const defaults = new Set<string>();
    for (const s of story.sentences) {
      for (const w of s.newWords) defaults.add(w.toLowerCase());
      if (defaults.size >= 4) break;
    }
    return defaults.size > 0 ? Array.from(defaults) : ["story", "teacher", "room"];
  }, [pickedWords, story.sentences]);

  const savedSetRef = useRef(new Set<string>());

  // Ensure every picked word is auto-saved to My Words with provenance tag
  useEffect(() => {
    for (const raw of wordsList) {
      const clean = raw.toLowerCase();
      if (savedSetRef.current.has(clean)) continue;
      savedSetRef.current.add(clean);

      const already = existingMyWords.find((m) => m.word.toLowerCase() === clean);
      if (already) continue;

      const match350 = words350.find((w) => w.word.toLowerCase() === clean);
      const matchOx = oxford.find((o) => o.word.toLowerCase() === clean);
      const storySentences = story.sentences
        .filter((s) => new RegExp(`\\b${clean}\\b`, "i").test(s.text))
        .map((s) => s.text);

      const examples = [
        ...storySentences,
        ...(match350?.exampleEn ? [match350.exampleEn] : []),
      ].slice(0, 3);

      const rec = createMyWordRecord({
        word: clean,
        pos: match350?.pos ?? matchOx?.pos ?? "word",
        meaningEn:
          match350?.exampleEn ??
          (storySentences[0] ? `Used in: "${storySentences[0]}"` : `Saved from ${story.title}`),
        meaningAr: match350?.arMeaning ?? null,
        examples,
        audioUrl: story.audioUrl,
        source: {
          stageId: story.id,
          part: story.partNumber,
          stepName: "Pick words",
          ...(storySentences[0] ? { sentenceText: storySentences[0] } : {}),
        },
      });
      void onSaveWord(rec);
    }
  }, [wordsList, existingMyWords, words350, oxford, story, onSaveWord]);

  return (
    <div className="dh-fade-up min-h-[360px] flex-1">
      <PageNavigator
        totalPages={wordsList.length}
        autoAdvanceEnabled={autoAdvanceEnabled}
        reduceMotion={reduceMotion}
        showDevMetrics={showDevMetrics}
        nextLabel="Next word"
        onCompleteStageRequest={onCompleteStep}
        renderPage={(pageIdx, controls) => {
          const word = wordsList[pageIdx] ?? wordsList[0] ?? "story";
          return (
            <WordPracticeSlide
              word={word}
              index={pageIdx}
              total={wordsList.length}
              story={story}
              words350={words350}
              oxford={oxford}
              showVerifiedArabic={showVerifiedArabic}
              onPracticed={() => {
                onMarkPracticed(word);
                if (pageIdx < wordsList.length - 1) {
                  controls.markCompleted();
                }
              }}
              onAdvance={() => {
                if (pageIdx < wordsList.length - 1) {
                  controls.goNext();
                } else {
                  onCompleteStep();
                }
              }}
            />
          );
        }}
      />
    </div>
  );
}

function WordPracticeSlide({
  word,
  index,
  total,
  story,
  words350,
  oxford,
  showVerifiedArabic,
  onPracticed,
  onAdvance,
}: {
  word: string;
  index: number;
  total: number;
  story: StoryPart;
  words350: readonly Word350Entry[];
  oxford: readonly OxfordWord[];
  showVerifiedArabic: boolean;
  onPracticed: () => void;
  onAdvance: () => void;
}) {
  const clean = word.toLowerCase();
  const match350 = words350.find((w) => w.word.toLowerCase() === clean);
  const matchOx = oxford.find((o) => o.word.toLowerCase() === clean);
  const pos = match350?.pos ?? matchOx?.pos ?? "word";

  const examples = useMemo(() => {
    const fromStory = story.sentences
      .filter((s) => new RegExp(`\\b${clean}\\b`, "i").test(s.text))
      .map((s) => s.text);
    const list = [...fromStory];
    if (match350?.exampleEn && !list.includes(match350.exampleEn)) {
      list.push(match350.exampleEn);
    }
    return list.slice(0, 3);
  }, [story.sentences, clean, match350]);

  const [listening, setListening] = useState(false);
  const [matchPct, setMatchPct] = useState<number | null>(null);
  const [sttMessage, setSttMessage] = useState<string | null>(null);
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [typed, setTyped] = useState("");
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const typingEval = evaluateTypingInput(word, typed);

  const handleSayIt = () => {
    const Ctor = getRecognitionConstructor();
    if (!Ctor) {
      setSttMessage("Voice check not supported in this browser. Type it instead.");
      setShowTypeBox(true);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "en-US";
      rec.continuous = false;
      rec.interimResults = false;
      rec.onstart = () => {
        setListening(true);
        setSttMessage(null);
      };
      rec.onresult = (evt) => {
        const transcript = evt.results[0]?.[0]?.transcript ?? "";
        const score = scoreSpokenWordMatch(word, transcript);
        setMatchPct(score);
        setListening(false);
        onPracticed();
      };
      rec.onerror = () => {
        setListening(false);
        setSttMessage("Could not hear clearly. Try again or type the word.");
      };
      rec.onend = () => setListening(false);
      recRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setShowTypeBox(true);
    }
  };

  return (
    <div className="grid gap-8 py-4 lg:grid-cols-[1fr_1.15fr] lg:items-start">
      <div className="space-y-4">
        <p className="text-xs font-semibold text-[#a8a2a3]">
          {pos} · word {index + 1} of {total}
        </p>

        <div className="flex flex-wrap items-center gap-4">
          <h2 className="text-4xl font-extrabold tracking-tight text-[#f4f1f0] sm:text-5xl">
            {word}
          </h2>
          <button
            type="button"
            onClick={() => simpleAudioPool.speakText(word)}
            aria-label={`Listen to ${word}`}
            className="flex size-11 items-center justify-center rounded-full border border-[#2b2728] bg-[#1b1819] text-[#2fd37a] hover:bg-[#231f21]"
          >
            <Volume2 className="size-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm font-medium text-[#a8a2a3]">{splitSyllablesHint(word)}</p>

        {showVerifiedArabic && match350?.arMeaning && (
          <p dir="rtl" className="dh-ar text-lg font-semibold text-[#2fd37a]">
            {match350.arMeaning}
          </p>
        )}

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={handleSayIt}
            aria-pressed={listening}
            className={`dh-simple-btn ${
              listening ? "dh-simple-btn-primary dh-mic-pulse" : "dh-simple-btn-primary"
            }`}
          >
            <Mic className="size-4" aria-hidden="true" />
            <span>{listening ? "Listening..." : "Say it"}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTypeBox((v) => !v)}
            className="dh-simple-btn dh-simple-btn-surface"
          >
            Type it
          </button>
        </div>

        {matchPct !== null && (
          <p className="text-sm font-semibold text-[#2fd37a]">Pronunciation match {matchPct}%</p>
        )}
        {sttMessage && <p className="text-xs text-[#ffb454]">{sttMessage}</p>}

        {showTypeBox && (
          <div className="dh-simple-card dh-fade-up max-w-sm space-y-2 p-3.5">
            <label htmlFor={`type-word-${clean}`} className="block text-xs text-[#a8a2a3]">
              Type &ldquo;{word}&rdquo;
            </label>
            <input
              id={`type-word-${clean}`}
              type="text"
              value={typed}
              onChange={(e) => {
                const v = e.target.value;
                setTyped(v);
                if (evaluateTypingInput(word, v).isComplete) {
                  onPracticed();
                }
              }}
              placeholder={word}
              className={`min-h-[44px] w-full rounded-[12px] border bg-[#0f0d0e] px-3 text-base font-semibold text-[#f4f1f0] outline-none ${
                typingEval.isComplete
                  ? "border-[#2fd37a]"
                  : typingEval.hadWrongChar
                    ? "border-[#ff5d5d]"
                    : "border-[#2b2728]"
              }`}
            />
            {typingEval.isComplete && (
              <p className="text-xs font-semibold text-[#2fd37a]">Matched cleanly</p>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-4">
          <span className="inline-flex min-h-[40px] items-center gap-2 rounded-[14px] border border-[#2b2728] bg-[#1b1819] px-4 text-xs font-semibold text-[#2fd37a]">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            <span>Saved to My Words</span>
          </span>
          <button type="button" onClick={onAdvance} className="dh-simple-btn dh-simple-btn-primary">
            {index < total - 1 ? "Next word" : "Continue to reading"}
          </button>
        </div>
      </div>

      {/* Right Column: Example Sentences */}
      <div className="space-y-3">
        {examples.length === 0 ? (
          <div className="dh-simple-card p-5 text-sm text-[#a8a2a3]">
            No additional example sentence in this unit.
          </div>
        ) : (
          examples.map((ex, exIdx) => (
            <div
              key={exIdx}
              className="dh-simple-card flex items-center justify-between gap-4 p-4 sm:p-5"
            >
              <p className="text-base font-bold text-[#f4f1f0] sm:text-lg">{ex}</p>
              <button
                type="button"
                onClick={() => simpleAudioPool.speakText(ex)}
                aria-label={`Play example ${exIdx + 1}`}
                className="flex size-11 shrink-0 items-center justify-center rounded-full border border-[#2b2728] bg-[#0f0d0e] text-[#2fd37a] hover:bg-[#231f21]"
              >
                <Volume2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
