import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Maximize2, Minimize2, Pause, Play, X } from "lucide-react";
import {
  loadCatalog,
  loadGrammarRules,
  loadOxfordLevels,
  loadStoryPart,
  loadWords350,
} from "@/lib/simple/data";
import { buildStagePlan } from "@/lib/simple/plan";
import type {
  CatalogItem,
  GrammarRule,
  OxfordWord,
  SkillAccuracy,
  SpeakingReport,
  StageSessionState,
  StoryPart,
  Word350Entry,
} from "@/lib/simple/schemas";
import { useSimpleStore } from "@/lib/simple/store/useSimpleStore";
import { simpleAudioPool } from "@/lib/simple/audio-pool";
import { formatMmSs, useActiveSessionTimer } from "@/lib/simple/session-timer";
import {
  enterFullscreenSafely,
  exitFullscreenSafely,
  requestScreenWakeLock,
  type WakeLockController,
} from "@/lib/simple/fullscreen";
import { findGrammarRule, getGrammarStageNode } from "@/lib/simple/grammar-path";
import { buildStageReport } from "@/lib/simple/report-aggregator";
import { UI_STRINGS, pickUi } from "@/content/simple/ui-strings";
import { StageStep1Listen } from "@/components/simple/stage/StageStep1Listen";
import { StageStep2Subtitles } from "@/components/simple/stage/StageStep2Subtitles";
import { StageStep3PickWords } from "@/components/simple/stage/StageStep3PickWords";
import { StageStep4PracticeWords } from "@/components/simple/stage/StageStep4PracticeWords";
import { StageStep5ReadAndType } from "@/components/simple/stage/StageStep5ReadAndType";
import { StageStep6Grammar } from "@/components/simple/stage/StageStep6Grammar";
import { StageStep7FreeWriting } from "@/components/simple/stage/StageStep7FreeWriting";
import { StageStep8FreeSpeaking } from "@/components/simple/stage/StageStep8FreeSpeaking";
import { StageAnalysisCard } from "@/components/simple/stage/StageAnalysisCard";
import { StageStep9FinalExam } from "@/components/simple/stage/StageStep9FinalExam";

interface StageSessionPageProps {
  stageId: string;
  initialStep?: number;
}

function createFreshSessionState(stageId: string, step = 1): StageSessionState {
  const now = new Date().toISOString();
  return {
    stageId,
    currentStep: Math.min(9, Math.max(1, step)),
    startedAt: now,
    updatedAt: now,
    activeElapsedSec: 0,
    pickedWords: [],
    practicedWords: [],
    typingAccuracyPct: 100,
    typingWpm: 0,
    missedWords: [],
    missedSentences: [],
    grammarCorrectCount: 0,
    grammarTotalCount: 0,
    writingDrafts: [],
    speakingTranscript: "",
    speakingElapsedSec: 0,
    speakingReport: null,
    stepStats: [],
    examResultBySkill: null,
    completed: false,
  };
}

export function StageSessionPage({ stageId, initialStep }: StageSessionPageProps) {
  const navigate = useNavigate();
  const {
    settings,
    progress,
    myWords,
    stageStates,
    reports,
    grammar,
    updateSettings,
    updateProgress,
    updateGrammar,
    upsertWord,
    saveStageState,
    saveReport,
  } = useSimpleStore();

  const existingSaved = stageStates[stageId] ?? null;
  const [session, setSession] = useState<StageSessionState>(() =>
    existingSaved
      ? {
          ...existingSaved,
          ...(initialStep ? { currentStep: Math.min(9, Math.max(1, initialStep)) } : {}),
        }
      : createFreshSessionState(stageId, initialStep ?? 1),
  );

  const [story, setStory] = useState<StoryPart | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [words350, setWords350] = useState<Word350Entry[]>([]);
  const [oxford, setOxford] = useState<OxfordWord[]>([]);
  const [grammarRules, setGrammarRules] = useState<GrammarRule[]>([]);
  const [showingStageAnalysis, setShowingStageAnalysis] = useState(false);
  const [stepBannerVisible, setStepBannerVisible] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [isFullscreenOverlay, setIsFullscreenOverlay] = useState(false);
  const [completionInfo, setCompletionInfo] = useState<{
    sessionId: string;
    overallPct: number;
    nextPartId: string | null;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const wakeLockRef = useRef<WakeLockController | null>(null);
  const stepStartElapsedRef = useRef<number>(session.activeElapsedSec);

  const todayUtcKey = new Date().toISOString().slice(0, 10);
  const studyDayOrdinal = useMemo(() => {
    const loggedDays = Object.keys(progress.minutesByDay).length;
    return Math.max(1, loggedDays + (progress.lastStudyUtcDay === todayUtcKey ? 0 : 1));
  }, [progress.minutesByDay, progress.lastStudyUtcDay, todayUtcKey]);

  const plan = useMemo(
    () => buildStagePlan(settings.dailyGoalMinutes, studyDayOrdinal),
    [settings.dailyGoalMinutes, studyDayOrdinal],
  );
  const totalPlannedSec = plan.perStageMinutes * 60;
  const timer = useActiveSessionTimer(totalPlannedSec, existingSaved?.activeElapsedSec ?? 0);
  const lang = settings.uiLang;

  useEffect(() => {
    if (timer.paused) {
      simpleAudioPool.stop();
    }
  }, [timer.paused]);

  useEffect(() => {
    if (initialStep && initialStep >= 1 && initialStep <= 9) {
      setShowingStageAnalysis(false);
      setCompletionInfo(null);
      setSession((prev) =>
        prev.currentStep === initialStep ? prev : { ...prev, currentStep: initialStep },
      );
    }
  }, [initialStep]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadStoryPart(stageId),
      loadCatalog(),
      loadWords350(),
      loadOxfordLevels(),
      loadGrammarRules(),
    ]).then(([st, cat, w350, ox, gr]) => {
      if (!active) return;
      setStory(st);
      setCatalog(cat);
      setWords350(w350);
      setOxford(ox);
      setGrammarRules(gr);
    });
    return () => {
      active = false;
    };
  }, [stageId]);

  useEffect(() => {
    if (!settings.fullscreenSessions) return;
    let mounted = true;
    void enterFullscreenSafely(containerRef.current).then((mode) => {
      if (!mounted) return;
      if (mode === "ios_overlay") {
        setIsFullscreenOverlay(true);
      }
    });
    void requestScreenWakeLock().then((ctrl) => {
      if (mounted) wakeLockRef.current = ctrl;
    });
    return () => {
      mounted = false;
      void exitFullscreenSafely();
      void wakeLockRef.current?.release();
    };
  }, [settings.fullscreenSessions]);

  useEffect(() => {
    const updated: StageSessionState = {
      ...session,
      activeElapsedSec: timer.activeElapsedSec,
      updatedAt: new Date().toISOString(),
    };
    void saveStageState(updated);
  }, [session, timer.activeElapsedSec, saveStageState]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.history.pushState({ dhStageGuard: true }, "");
    const onPopState = () => {
      setConfirmExitOpen(true);
      window.history.pushState({ dhStageGuard: true }, "");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const currentStepDef = plan.steps.find((s) => s.step === session.currentStep) ??
    plan.steps[0] ?? {
      step: session.currentStep,
      key: "listen",
      titleEn: "Listen",
      titleAr: "استمع",
      defaultMinutes: 4,
      plannedMinutes: 4,
    };

  const advanceToStep = useCallback(
    (nextStep: number, accuracyForCurrent?: number) => {
      const elapsedForStep = Math.max(1, timer.activeElapsedSec - stepStartElapsedRef.current);
      stepStartElapsedRef.current = timer.activeElapsedSec;

      setSession((prev) => {
        const filteredStats = prev.stepStats.filter((st) => st.step !== prev.currentStep);
        const nextStats = [
          ...filteredStats,
          {
            step: prev.currentStep,
            name: currentStepDef.titleEn,
            elapsedSec: elapsedForStep,
            accuracyPct: accuracyForCurrent ?? prev.typingAccuracyPct,
            completed: true,
          },
        ];

        const stepNums = plan.steps.map((s) => s.step);
        const target = stepNums.find((num) => num >= nextStep) ?? Math.min(9, nextStep);

        return {
          ...prev,
          currentStep: target,
          stepStats: nextStats,
        };
      });

      setStepBannerVisible(true);
      setTimeout(() => setStepBannerVisible(false), 600);
    },
    [timer.activeElapsedSec, currentStepDef.titleEn, plan.steps],
  );

  const toggleFullscreen = async () => {
    if (typeof document !== "undefined" && document.fullscreenElement) {
      await exitFullscreenSafely();
      setIsFullscreenOverlay(false);
    } else if (isFullscreenOverlay) {
      setIsFullscreenOverlay(false);
    } else {
      const mode = await enterFullscreenSafely(containerRef.current);
      if (mode === "ios_overlay") setIsFullscreenOverlay(true);
    }
  };

  const handleRecordStep5Metrics = useCallback(
    (m: { accuracyPct: number; wpm: number; missedWords: string[]; missedSentences: string[] }) => {
      setSession((prev) => {
        if (
          prev.typingAccuracyPct === m.accuracyPct &&
          prev.typingWpm === m.wpm &&
          prev.missedWords.length === m.missedWords.length &&
          prev.missedSentences.length === m.missedSentences.length
        ) {
          return prev;
        }
        return {
          ...prev,
          typingAccuracyPct: m.accuracyPct,
          typingWpm: m.wpm,
          missedWords: m.missedWords,
          missedSentences: m.missedSentences,
        };
      });
    },
    [],
  );

  const nextPartId = useMemo(() => {
    if (catalog.length === 0) return null;
    const allParts = catalog.flatMap((c) => c.partIds);
    const idx = allParts.indexOf(stageId);
    if (idx >= 0 && idx + 1 < allParts.length) {
      return allParts[idx + 1] ?? null;
    }
    return null;
  }, [catalog, stageId]);

  const handleFinishStageExam = async (
    result: { overallPct: number; bySkill: SkillAccuracy },
    afterAction: "report" | "next" = "report",
  ) => {
    if (!story) return;
    const grammarNode = getGrammarStageNode(story.grammarStageId);
    const grammarRule = findGrammarRule(grammarRules, grammarNode.primaryRuleId);

    const sessionId = `${stageId}-${Date.now()}`;
    const completedSession: StageSessionState = {
      ...session,
      activeElapsedSec: timer.activeElapsedSec,
      examResultBySkill: result.bySkill,
      completed: true,
      updatedAt: new Date().toISOString(),
    };

    const report = buildStageReport({
      sessionId,
      stageTitle: story.title,
      session: completedSession,
      grammarRule,
      examBySkill: result.bySkill,
      previousReports: reports,
    });

    await saveStageState(completedSession);
    await saveReport(report);

    const todayKey = new Date().toISOString().slice(0, 10);
    const addedMinutes = Math.max(1, Math.round(timer.activeElapsedSec / 60));
    const prevMinutesToday = progress.minutesByDay[todayKey] ?? 0;
    const completedIds = progress.completedStageIds.includes(stageId)
      ? progress.completedStageIds
      : [...progress.completedStageIds, stageId];

    const isNewStudyDay = progress.lastStudyUtcDay !== todayKey;
    await updateProgress({
      completedStageIds: completedIds,
      currentStageNumber:
        progress.currentStageNumber + (progress.completedStageIds.includes(stageId) ? 0 : 1),
      lastStudyUtcDay: todayKey,
      streakDays: isNewStudyDay ? progress.streakDays + 1 : Math.max(1, progress.streakDays),
      minutesByDay: {
        ...progress.minutesByDay,
        [todayKey]: prevMinutesToday + addedMinutes,
      },
    });

    await exitFullscreenSafely();

    if (afterAction === "next" && nextPartId) {
      setCompletionInfo({ sessionId, overallPct: result.overallPct, nextPartId });
      return;
    }

    void navigate({
      to: "/learn/report/$sessionId",
      params: { sessionId },
    });
  };

  const progressFraction = Math.min(1, Math.max(0.05, session.currentStep / 9));
  const activeGrammarNode = story ? getGrammarStageNode(story.grammarStageId) : null;
  const activeGrammarRule =
    story && activeGrammarNode && grammarRules.length > 0
      ? findGrammarRule(grammarRules, activeGrammarNode.primaryRuleId)
      : null;

  return (
    <div
      ref={containerRef}
      data-reduce-motion={settings.reduceMotion ? "true" : "false"}
      className={`dh-simple flex min-h-dvh flex-col bg-[#0f0d0e] text-[#f4f1f0] ${
        isFullscreenOverlay ? "fixed inset-0 z-50" : ""
      }`}
    >
      {/* Top 4px GPU scaleX Progress Bar */}
      <div className="h-1 w-full overflow-hidden bg-[#1b1819]">
        <div
          className="dh-progress-fill h-full w-full bg-[#2fd37a]"
          style={{ transform: `scaleX(${progressFraction})` }}
        />
      </div>

      {/* Top Bar */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pt-4 sm:px-8">
        <div className="flex items-center gap-3">
          <span
            dir={lang === "ar" ? "rtl" : "ltr"}
            className="inline-flex min-h-[34px] items-center rounded-full bg-[#2fd37a] px-3.5 text-xs font-extrabold text-[#072213]"
          >
            {lang === "ar"
              ? `${pickUi(UI_STRINGS.session.stepOf, "ar")} ${session.currentStep} ${pickUi(UI_STRINGS.session.of, "ar")} 9`
              : `Step ${session.currentStep} of 9`}
          </span>
          <span
            dir={lang === "ar" ? "rtl" : "ltr"}
            className="text-sm font-semibold text-[#a8a2a3]"
          >
            {lang === "ar" ? currentStepDef.titleAr : currentStepDef.titleEn}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            dir={lang === "ar" ? "rtl" : "ltr"}
            onClick={timer.toggleManualPause}
            aria-label={
              timer.paused
                ? pickUi(UI_STRINGS.session.resume, lang)
                : pickUi(UI_STRINGS.session.pause, lang)
            }
            aria-pressed={timer.paused}
            className="dh-simple-btn dh-simple-btn-surface h-10 px-3 text-xs"
          >
            {timer.paused ? (
              <Play className="size-3.5" aria-hidden="true" />
            ) : (
              <Pause className="size-3.5" aria-hidden="true" />
            )}
            <span>
              {timer.paused
                ? pickUi(UI_STRINGS.session.resume, lang)
                : pickUi(UI_STRINGS.session.pause, lang)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={
              isFullscreenOverlay
                ? pickUi(UI_STRINGS.session.fullscreenExit, lang)
                : pickUi(UI_STRINGS.session.fullscreenEnter, lang)
            }
            className="dh-simple-btn dh-simple-btn-surface h-10 w-10 px-0"
          >
            {isFullscreenOverlay ? (
              <Minimize2 className="size-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setConfirmExitOpen(true)}
            aria-label={pickUi(UI_STRINGS.session.leaveStage, lang)}
            className="dh-simple-btn dh-simple-btn-surface h-10 w-10 px-0"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Subtle 600ms Step Banner on transition */}
      {stepBannerVisible && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center">
          <div
            dir={lang === "ar" ? "rtl" : "ltr"}
            className="dh-fade-up rounded-full border border-[#2fd37a] bg-[#1b1819] px-5 py-2 text-xs font-extrabold text-[#2fd37a] shadow-lg"
          >
            {lang === "ar"
              ? `${pickUi(UI_STRINGS.session.stepOf, "ar")} ${session.currentStep} ${pickUi(UI_STRINGS.session.of, "ar")} 9 · ${currentStepDef.titleAr}`
              : `Step ${session.currentStep} of 9 · ${currentStepDef.titleEn}`}
          </div>
        </div>
      )}

      {/* Paused Overlay Banner */}
      {timer.paused && (
        <div
          role="status"
          aria-live="polite"
          className="mx-auto mt-3 flex w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-8"
        >
          <div className="dh-simple-card flex w-full items-center justify-between gap-3 border-[#ffb454]/60 px-4 py-3 text-xs">
            <span dir={lang === "ar" ? "rtl" : "ltr"} className="font-semibold text-[#ffb454]">
              {timer.pauseReason === "idle"
                ? pickUi(UI_STRINGS.session.idlePaused, lang)
                : pickUi(UI_STRINGS.session.pausedNotice, lang)}
            </span>
            <button
              type="button"
              dir={lang === "ar" ? "rtl" : "ltr"}
              onClick={timer.resume}
              className="dh-simple-btn dh-simple-btn-primary h-9 px-4 text-xs"
            >
              {pickUi(UI_STRINGS.session.resume, lang)}
            </button>
          </div>
        </div>
      )}

      {/* Main Step Workspace */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-6 sm:px-8">
        {completionInfo ? (
          <div className="dh-fade-up mx-auto w-full max-w-md space-y-6 rounded-[24px] border border-[#2fd37a]/40 bg-[#141112] p-8 text-center">
            <div className="dh-correct-anim mx-auto flex size-16 items-center justify-center rounded-full bg-[#2fd37a] text-[#072213]">
              <Check className="size-8 stroke-[3]" aria-hidden="true" />
            </div>
            <div className="space-y-2" dir={lang === "ar" ? "rtl" : "ltr"}>
              <p className="text-xs font-bold uppercase tracking-wider text-[#2fd37a]">
                {pickUi(UI_STRINGS.session.stageComplete, lang)} · {completionInfo.overallPct}%
              </p>
              <h2 className="text-2xl font-extrabold text-[#f4f1f0]">{story?.title ?? stageId}</h2>
              <p className="text-sm text-[#a8a2a3]">
                {pickUi(UI_STRINGS.session.nextStagePrompt, lang)}
              </p>
            </div>
            <div className="flex flex-col gap-3">
              {completionInfo.nextPartId && (
                <button
                  type="button"
                  dir={lang === "ar" ? "rtl" : "ltr"}
                  onClick={() => {
                    const nextId = completionInfo.nextPartId!;
                    setCompletionInfo(null);
                    void navigate({
                      to: "/learn/stage/$stageId",
                      params: { stageId: nextId },
                    });
                  }}
                  className="dh-simple-btn dh-simple-btn-primary w-full"
                >
                  {pickUi(UI_STRINGS.session.startNextPart, lang)}
                </button>
              )}
              <button
                type="button"
                dir={lang === "ar" ? "rtl" : "ltr"}
                onClick={() =>
                  void navigate({
                    to: "/learn/report/$sessionId",
                    params: { sessionId: completionInfo.sessionId },
                  })
                }
                className="dh-simple-btn dh-simple-btn-surface w-full"
              >
                {pickUi(UI_STRINGS.session.viewReport, lang)}
              </button>
            </div>
          </div>
        ) : !story ? (
          <div className="dh-simple-card mx-auto w-full max-w-md p-6 text-center text-sm text-[#a8a2a3]">
            Loading stage {stageId}...
          </div>
        ) : session.currentStep === 1 ? (
          <StageStep1Listen
            story={story}
            audioSpeed={settings.audioSpeed}
            sessionPaused={timer.paused}
            onChangeSpeed={(speed) => void updateSettings({ audioSpeed: speed })}
            onCompleteStep={() => advanceToStep(2, 100)}
          />
        ) : session.currentStep === 2 ? (
          <StageStep2Subtitles
            story={story}
            audioSpeed={settings.audioSpeed}
            showVerifiedArabic={settings.showVerifiedArabic}
            reduceMotion={settings.reduceMotion}
            showDevMetrics={progress.devFpsOverlay}
            sessionPaused={timer.paused}
            onChangeSpeed={(speed) => void updateSettings({ audioSpeed: speed })}
            onCompleteStep={() => advanceToStep(3, 100)}
          />
        ) : session.currentStep === 3 ? (
          <StageStep3PickWords
            story={story}
            words350={words350}
            oxford={oxford}
            selectedWords={session.pickedWords}
            onChangeSelectedWords={(next) => setSession((prev) => ({ ...prev, pickedWords: next }))}
            onPracticeWords={() => advanceToStep(4, 100)}
          />
        ) : session.currentStep === 4 ? (
          <StageStep4PracticeWords
            story={story}
            pickedWords={session.pickedWords}
            words350={words350}
            oxford={oxford}
            existingMyWords={myWords}
            showVerifiedArabic={settings.showVerifiedArabic}
            autoAdvanceEnabled={settings.autoAdvance}
            reduceMotion={settings.reduceMotion}
            showDevMetrics={progress.devFpsOverlay}
            onSaveWord={upsertWord}
            onMarkPracticed={(w) =>
              setSession((prev) => ({
                ...prev,
                practicedWords: prev.practicedWords.includes(w)
                  ? prev.practicedWords
                  : [...prev.practicedWords, w],
              }))
            }
            onCompleteStep={() => advanceToStep(5, 100)}
          />
        ) : session.currentStep === 5 ? (
          <StageStep5ReadAndType
            story={story}
            words350={words350}
            oxford={oxford}
            myWords={myWords}
            pickedWords={session.pickedWords}
            audioSpeed={settings.audioSpeed}
            showVerifiedArabic={settings.showVerifiedArabic}
            reduceMotion={settings.reduceMotion}
            showDevMetrics={progress.devFpsOverlay}
            sessionPaused={timer.paused}
            onChangeSpeed={(speed) => void updateSettings({ audioSpeed: speed })}
            onUpsertWord={upsertWord}
            onRecordMetrics={handleRecordStep5Metrics}
            onCompleteStep={() => advanceToStep(6, session.typingAccuracyPct)}
          />
        ) : session.currentStep === 6 && grammarRules.length > 0 ? (
          <StageStep6Grammar
            grammarStageId={story.grammarStageId}
            grammarRules={grammarRules}
            grammarState={grammar}
            onSaveGrammarProgress={updateGrammar}
            onRecordCounts={(correct, total) =>
              setSession((prev) => ({
                ...prev,
                grammarCorrectCount: correct,
                grammarTotalCount: total,
              }))
            }
            onCompleteStep={() => {
              const gAcc =
                session.grammarTotalCount > 0
                  ? Math.round((session.grammarCorrectCount / session.grammarTotalCount) * 100)
                  : 100;
              advanceToStep(7, gAcc);
            }}
          />
        ) : session.currentStep === 7 ? (
          <StageStep7FreeWriting
            story={story}
            targetWords={session.pickedWords}
            initialDrafts={session.writingDrafts}
            onSaveDrafts={(drafts) => setSession((prev) => ({ ...prev, writingDrafts: drafts }))}
            onCompleteStep={() => advanceToStep(8, 100)}
          />
        ) : session.currentStep === 8 && !showingStageAnalysis ? (
          <StageStep8FreeSpeaking
            story={story}
            targetWords={session.pickedWords}
            initialTranscript={session.speakingTranscript}
            initialElapsedSec={session.speakingElapsedSec}
            sessionPaused={timer.paused}
            onFinishSpeaking={(transcript, elapsedSec) => {
              setSession((prev) => ({
                ...prev,
                speakingTranscript: transcript,
                speakingElapsedSec: elapsedSec,
              }));
              setShowingStageAnalysis(true);
            }}
          />
        ) : session.currentStep === 8 && showingStageAnalysis ? (
          <StageAnalysisCard
            stageTitle={story.title}
            session={session}
            transcript={session.speakingTranscript}
            onSaveSpeakingReport={(rep: SpeakingReport) =>
              setSession((prev) => ({ ...prev, speakingReport: rep }))
            }
            onSpeakAgain={() => {
              setShowingStageAnalysis(false);
              setSession((prev) => ({ ...prev, speakingReport: null }));
            }}
            onContinueToExam={() => {
              setShowingStageAnalysis(false);
              advanceToStep(9, 100);
            }}
          />
        ) : session.currentStep === 9 && activeGrammarRule ? (
          <StageStep9FinalExam
            story={story}
            pickedWords={session.pickedWords}
            words350={words350}
            grammarRule={activeGrammarRule}
            uiLang={lang}
            hasNextPart={Boolean(nextPartId)}
            onFinishExam={(res, action) => void handleFinishStageExam(res, action)}
          />
        ) : (
          <div className="dh-simple-card mx-auto p-6 text-xs text-[#a8a2a3]">
            Preparing step {session.currentStep}...
          </div>
        )}
      </main>

      {/* Bottom Center Stats Pill */}
      <footer className="pb-5 text-center">
        <div
          dir={lang === "ar" ? "rtl" : "ltr"}
          className="dh-simple-tabular inline-flex items-center gap-3 rounded-full border border-[#2b2728] bg-[#1b1819] px-5 py-2 text-xs font-semibold text-[#f4f1f0]"
        >
          <span>
            {formatMmSs(timer.remainingSec)} {pickUi(UI_STRINGS.session.left, lang)}
          </span>
          <span className="text-[#5d5658]">·</span>
          <span>
            {lang === "ar"
              ? `${pickUi(UI_STRINGS.session.stepOf, "ar")} ${session.currentStep} ${pickUi(UI_STRINGS.session.of, "ar")} 9`
              : `Step ${session.currentStep} of 9`}
          </span>
          <span className="text-[#5d5658]">·</span>
          <span className="text-[#2fd37a]">
            {session.typingAccuracyPct}% {pickUi(UI_STRINGS.session.accuracy, lang)}
          </span>
        </div>
      </footer>

      {/* Exit Confirmation Dialog */}
      {confirmExitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-stage-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            dir={lang === "ar" ? "rtl" : "ltr"}
            className="dh-simple-card w-full max-w-sm space-y-4 p-6"
          >
            <h2 id="leave-stage-title" className="text-xl font-extrabold text-[#f4f1f0]">
              {pickUi(UI_STRINGS.session.exitConfirm, lang)}
            </h2>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="dh-simple-btn dh-simple-btn-surface"
              >
                {pickUi(UI_STRINGS.session.stayInStage, lang)}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  void exitFullscreenSafely();
                  void navigate({ to: "/learn/level" });
                }}
                className="dh-simple-btn dh-simple-btn-primary"
              >
                {pickUi(UI_STRINGS.session.leaveStage, lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
