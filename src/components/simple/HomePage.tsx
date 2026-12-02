import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { UI_STRINGS, pickUi } from "@/content/simple/ui-strings";
import {
  DAILY_GOAL_PRESETS,
  clampDailyGoalMinutes,
  computeStagesToday,
  formatGoalLabel,
  getGreetingTimeSlot,
} from "@/lib/simple/plan";
import { useSimpleStore } from "@/lib/simple/store/useSimpleStore";
import { startSmoothViewTransition } from "@/lib/simple/usePageNavigator";

export function HomePage() {
  const { settings, progress, updateSettings } = useSimpleStore();
  const navigate = useNavigate();
  const [customOpen, setCustomOpen] = useState(
    !DAILY_GOAL_PRESETS.includes(settings.dailyGoalMinutes as (typeof DAILY_GOAL_PRESETS)[number]),
  );
  const [customVal, setCustomVal] = useState(String(settings.dailyGoalMinutes));

  const lang = settings.uiLang;
  const slot = getGreetingTimeSlot(new Date().getHours());
  const greeting =
    slot === "morning"
      ? pickUi(UI_STRINGS.home.greetingMorning, lang)
      : slot === "afternoon"
        ? pickUi(UI_STRINGS.home.greetingAfternoon, lang)
        : pickUi(UI_STRINGS.home.greetingEvening, lang);

  const stagesToday = computeStagesToday(settings.dailyGoalMinutes);

  function selectGoal(minutes: number) {
    const clamped = clampDailyGoalMinutes(minutes);
    setCustomOpen(false);
    setCustomVal(String(clamped));
    void updateSettings({ dailyGoalMinutes: clamped });
  }

  function applyCustom() {
    const clamped = clampDailyGoalMinutes(Number(customVal));
    setCustomVal(String(clamped));
    void updateSettings({ dailyGoalMinutes: clamped });
  }

  function handleContinue() {
    startSmoothViewTransition(() => {
      void navigate({ to: "/learn/level" });
    });
  }

  return (
    <div className="flex min-h-[65dvh] flex-col justify-center py-4 lg:py-8">
      <div className="max-w-2xl space-y-6">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#2fd37a]" dir={lang === "ar" ? "rtl" : "ltr"}>
            {greeting}
          </p>
          <h1
            className="text-3xl font-extrabold tracking-tight text-[#f4f1f0] sm:text-5xl"
            dir={lang === "ar" ? "rtl" : "ltr"}
          >
            {pickUi(UI_STRINGS.home.question, lang)}
          </h1>
        </div>

        {/* Daily goal chips 30m..6h + Custom */}
        <div className="space-y-3">
          <div
            className="flex flex-wrap items-center gap-2.5"
            role="group"
            aria-label="Daily time goal"
          >
            {DAILY_GOAL_PRESETS.map((mins) => {
              const active = !customOpen && settings.dailyGoalMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  onClick={() => selectGoal(mins)}
                  className="dh-simple-pill dh-simple-tabular"
                >
                  {formatGoalLabel(mins)}
                </button>
              );
            })}
            <button
              type="button"
              data-active={customOpen ? "true" : "false"}
              aria-pressed={customOpen}
              onClick={() => setCustomOpen((v) => !v)}
              className="dh-simple-pill"
            >
              {pickUi(UI_STRINGS.home.customMinutes, lang)}
            </button>
          </div>

          {customOpen && (
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="custom-goal-minutes" className="text-sm text-[#a8a2a3]">
                Minutes (30–360):
              </label>
              <input
                id="custom-goal-minutes"
                type="number"
                min={30}
                max={360}
                step={15}
                value={customVal}
                onChange={(e) => setCustomVal(e.target.value)}
                className="h-11 w-24 rounded-[12px] border border-[#2b2728] bg-[#1b1819] px-3 font-semibold text-[#f4f1f0] dh-simple-tabular"
              />
              <button
                type="button"
                onClick={applyCustom}
                className="dh-simple-btn dh-simple-btn-surface"
              >
                Apply
              </button>
            </div>
          )}

          <p className="text-sm text-[#a8a2a3]" dir={lang === "ar" ? "rtl" : "ltr"}>
            {pickUi(UI_STRINGS.home.goalRangeNote, lang)}
            {stagesToday > 1
              ? ` · ${stagesToday} ${pickUi(UI_STRINGS.level.stagesToday, lang)}`
              : ""}
          </p>
        </div>

        {/* Big Continue button + resume indicator */}
        <div className="flex flex-col items-start gap-4 pt-2 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleContinue}
            className="dh-simple-btn dh-simple-btn-primary w-full px-8 text-base sm:w-auto"
          >
            {pickUi(UI_STRINGS.home.continueBtn, lang)}
          </button>
          <p className="text-sm text-[#a8a2a3]" dir={lang === "ar" ? "rtl" : "ltr"}>
            {pickUi(UI_STRINGS.home.picksUpAt, lang)}{" "}
            <span className="font-semibold text-[#f4f1f0]">
              {pickUi(UI_STRINGS.home.stageLabel, lang)} {progress.currentStageNumber}
            </span>
          </p>
        </div>

        <p className="text-sm text-[#5d5658]" dir={lang === "ar" ? "rtl" : "ltr"}>
          {pickUi(UI_STRINGS.home.swipeHint, lang)}
        </p>
      </div>
    </div>
  );
}
