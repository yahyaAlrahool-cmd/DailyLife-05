import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Check, Mic, Volume2 } from "lucide-react";
import { useSimpleStore } from "@/lib/simple/store/useSimpleStore";
import { simpleAudioPool } from "@/lib/simple/audio-pool";
import { loadOxfordLevels, loadWords350 } from "@/lib/simple/data";
import type { OxfordWord, Word350Entry } from "@/lib/simple/schemas";
import {
  evaluateTypingInput,
  scoreSpokenWordMatch,
  splitSyllablesHint,
} from "@/lib/simple/typing-matcher";
import {
  buildWordQuizQuestion,
  deriveWordStatus,
  formatWordSourceTag,
  rateMyWordWithFsrs,
} from "@/lib/simple/word-bank";
import { getRecognitionConstructor, type SpeechRecognitionLike } from "@/lib/speech";
import { UI_STRINGS, pickUi } from "@/content/simple/ui-strings";

type DrillMode = "listen" | "say" | "type" | "quiz";

export function WordDetailPage({ wordId }: { wordId: string }) {
  const { myWords, settings, upsertWord } = useSimpleStore();
  const lang = settings.uiLang;
  const record = myWords.find((w) => w.id === wordId);

  const [drill, setDrill] = useState<DrillMode>("listen");
  const [typed, setTyped] = useState("");
  const [sayMatch, setSayMatch] = useState<number | null>(null);
  const [sayListening, setSayListening] = useState(false);
  const [sayNote, setSayNote] = useState<string | null>(null);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);

  const [words350, setWords350] = useState<Word350Entry[]>([]);
  const [oxford, setOxford] = useState<OxfordWord[]>([]);
  const recRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([loadWords350(), loadOxfordLevels()]).then(([w, o]) => {
      if (!active) return;
      setWords350(w);
      setOxford(o);
    });
    return () => {
      active = false;
      try {
        recRef.current?.abort?.();
      } catch {
        // ignore
      }
    };
  }, []);

  const quiz = useMemo(() => {
    if (!record) return null;
    return buildWordQuizQuestion({
      targetWord: record.word,
      sentence: record.examples[0] ?? record.meaningEn,
      words350,
      oxford,
      myWords,
    });
  }, [record, words350, oxford, myWords]);

  if (!record) {
    return (
      <div className="dh-simple-card mx-auto max-w-md space-y-4 p-6 text-center">
        <h1 className="text-2xl font-extrabold text-[#f4f1f0]">Word not found</h1>
        <p className="text-xs text-[#a8a2a3]">
          Pick words in Step 3 of a stage to practice and review them here.
        </p>
        <Link
          to="/words"
          dir={lang === "ar" ? "rtl" : "ltr"}
          className="dh-simple-btn dh-simple-btn-primary"
        >
          {pickUi(UI_STRINGS.words.backToAllWords, lang)}
        </Link>
      </div>
    );
  }

  const status = deriveWordStatus(record);
  const typingEval = evaluateTypingInput(record.word, typed);
  const nextReviewDays = Math.max(
    0,
    Math.ceil((new Date(record.fsrsCard.dueAt).getTime() - Date.now()) / 86_400_000),
  );
  const nextReviewLabel =
    nextReviewDays === 0
      ? "due today"
      : nextReviewDays === 1
        ? "tomorrow"
        : `in ${nextReviewDays}d`;

  const startSayIt = () => {
    setDrill("say");
    const Ctor = getRecognitionConstructor();
    if (!Ctor) {
      setSayNote("Speech recognition is not supported in this browser. Try Type it instead.");
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "en-US";
      rec.continuous = false;
      rec.interimResults = false;
      rec.onstart = () => {
        setSayListening(true);
        setSayNote(null);
      };
      rec.onresult = (evt) => {
        const text = evt.results[0]?.[0]?.transcript ?? "";
        const score = scoreSpokenWordMatch(record.word, text);
        setSayMatch(score);
        setSayListening(false);
        void upsertWord(rateMyWordWithFsrs(record, score >= 75 ? "Good" : "Hard"));
      };
      rec.onerror = () => {
        setSayListening(false);
        setSayNote("Could not capture speech. Try again or practice typing.");
      };
      rec.onend = () => setSayListening(false);
      recRef.current = rec;
      rec.start();
    } catch {
      setSayListening(false);
    }
  };

  return (
    <div className="dh-fade-up space-y-6">
      <Link
        to="/words"
        dir={lang === "ar" ? "rtl" : "ltr"}
        className="inline-flex items-center gap-2 text-xs font-semibold text-[#a8a2a3] hover:text-[#f4f1f0]"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        <span>{pickUi(UI_STRINGS.words.backToAllWords, lang)}</span>
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-start">
        <div className="space-y-4">
          <span className="inline-flex items-center rounded-full border border-[#2b2728] bg-[#1b1819] px-3.5 py-1.5 text-xs font-semibold text-[#2fd37a]">
            {formatWordSourceTag(record.source)}
          </span>

          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-4xl font-extrabold tracking-tight text-[#f4f1f0] sm:text-5xl">
              {record.word}
            </h1>
            <button
              type="button"
              onClick={() => simpleAudioPool.speakText(record.word)}
              aria-label={`Listen to ${record.word}`}
              className="flex size-11 items-center justify-center rounded-full border border-[#2b2728] bg-[#1b1819] text-[#2fd37a] hover:bg-[#231f21]"
            >
              <Volume2 className="size-5" aria-hidden="true" />
            </button>
          </div>

          <p className="text-sm text-[#a8a2a3]">
            {record.pos} · {status} · next review {nextReviewLabel} ·{" "}
            {splitSyllablesHint(record.word)}
          </p>

          {settings.showVerifiedArabic && record.meaningAr && (
            <p dir="rtl" className="dh-ar text-lg font-bold text-[#2fd37a]">
              {record.meaningAr}
            </p>
          )}

          {/* 4 Practice Action Tabs */}
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                setDrill("listen");
                simpleAudioPool.speakText(record.word);
              }}
              className={`dh-simple-btn h-11 px-4 text-xs ${
                drill === "listen" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              }`}
            >
              {pickUi(UI_STRINGS.words.listen, lang)}
            </button>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={startSayIt}
              aria-pressed={sayListening}
              className={`dh-simple-btn h-11 px-4 text-xs ${
                drill === "say" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              } ${sayListening ? "dh-mic-pulse" : ""}`}
            >
              <Mic className="size-3.5" aria-hidden="true" />
              <span>{sayListening ? "..." : pickUi(UI_STRINGS.words.sayIt, lang)}</span>
            </button>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => setDrill("type")}
              className={`dh-simple-btn h-11 px-4 text-xs ${
                drill === "type" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              }`}
            >
              {pickUi(UI_STRINGS.words.typeIt, lang)}
            </button>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={() => {
                setQuizChoice(null);
                setDrill("quiz");
              }}
              className={`dh-simple-btn h-11 px-4 text-xs ${
                drill === "quiz" ? "dh-simple-btn-primary" : "dh-simple-btn-surface"
              }`}
            >
              {pickUi(UI_STRINGS.words.quizMe, lang)}
            </button>
          </div>

          {/* Drill Workspace */}
          {drill === "say" && (
            <div className="dh-simple-card p-4 text-xs">
              {sayMatch !== null ? (
                <p className="font-semibold text-[#2fd37a]">Pronunciation match: {sayMatch}%</p>
              ) : (
                <p className="text-[#a8a2a3]">
                  {sayNote ?? "Tap Say it above and speak the word aloud."}
                </p>
              )}
            </div>
          )}

          {drill === "type" && (
            <div className="dh-simple-card space-y-2 p-4">
              <label htmlFor="detail-type-word" className="block text-xs text-[#a8a2a3]">
                Type the word accurately
              </label>
              <input
                id="detail-type-word"
                type="text"
                value={typed}
                onChange={(e) => {
                  const v = e.target.value;
                  setTyped(v);
                  if (evaluateTypingInput(record.word, v).isComplete) {
                    void upsertWord(rateMyWordWithFsrs(record, "Good"));
                  }
                }}
                placeholder={record.word}
                className={`min-h-[44px] w-full rounded-[12px] border bg-[#0f0d0e] px-3 text-sm font-semibold text-[#f4f1f0] outline-none ${
                  typingEval.isComplete
                    ? "border-[#2fd37a]"
                    : typingEval.hadWrongChar
                      ? "border-[#ff5d5d]"
                      : "border-[#2b2728]"
                }`}
              />
              {typingEval.isComplete && (
                <p className="text-xs font-semibold text-[#2fd37a]">Matched & updated FSRS!</p>
              )}
            </div>
          )}

          {drill === "quiz" && quiz && (
            <div className="dh-simple-card space-y-3 p-4">
              <p className="text-sm font-bold text-[#f4f1f0]">{quiz.prompt}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {quiz.options.map((opt, idx) => {
                  const right = idx === quiz.correctIndex;
                  const picked = quizChoice === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setQuizChoice(idx);
                        void upsertWord(rateMyWordWithFsrs(record, right ? "Good" : "Again"));
                      }}
                      className={`flex min-h-[44px] items-center justify-between rounded-[12px] border px-3 text-left text-xs font-semibold ${
                        quizChoice !== null && right
                          ? "dh-correct-anim border-[#2fd37a] bg-[#2fd37a] text-[#072213]"
                          : picked && !right
                            ? "dh-wrong-shake border-[#ff5d5d] bg-[#ff5d5d]/15 text-[#ff5d5d]"
                            : "border-[#2b2728] bg-[#0f0d0e] text-[#f4f1f0]"
                      }`}
                    >
                      <span>{opt}</span>
                      {quizChoice !== null && right && (
                        <Check className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Examples & Jump Back to Stage */}
        <div className="space-y-3">
          {record.examples.slice(0, 3).map((ex, i) => (
            <div
              key={i}
              className="dh-simple-card flex items-center justify-between gap-4 p-4 sm:p-5"
            >
              <p className="text-base font-bold text-[#f4f1f0]">{ex}</p>
              <button
                type="button"
                onClick={() => simpleAudioPool.speakText(ex)}
                aria-label={`Play example ${i + 1}`}
                className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[#2b2728] bg-[#0f0d0e] text-[#2fd37a]"
              >
                <Volume2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          ))}

          <Link
            to="/learn/session/$stageId"
            params={{ stageId: record.source.stageId }}
            className="dh-simple-card flex items-center justify-between gap-4 p-4 sm:p-5 hover:border-[#2fd37a]"
          >
            <div>
              <p className="text-base font-bold text-[#f4f1f0]">
                Open story: Stage {record.source.stageId}, Part {record.source.part}
              </p>
              {record.source.sentenceText && (
                <p className="mt-1 text-xs text-[#a8a2a3]">{record.source.sentenceText}</p>
              )}
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-[#2b2728] bg-[#0f0d0e] text-[#2fd37a]">
              <Volume2 className="size-4" aria-hidden="true" />
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
