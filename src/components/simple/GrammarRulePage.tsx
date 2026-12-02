import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { UI_STRINGS, pickUi } from "@/content/simple/ui-strings";
import { loadGrammarRules } from "@/lib/simple/data";
import { findGrammarRule, GRAMMAR_PATH_116 } from "@/lib/simple/grammar-path";
import type { GrammarRule } from "@/lib/simple/schemas";
import { useSimpleStore } from "@/lib/simple/store/useSimpleStore";
import { StageStep6Grammar } from "@/components/simple/stage/StageStep6Grammar";

export function GrammarRulePage({ ruleId }: { ruleId: string }) {
  const { settings, grammar, updateGrammar } = useSimpleStore();
  const [rules, setRules] = useState<GrammarRule[]>([]);
  const [practicing, setPracticing] = useState(false);

  const lang = settings.uiLang;
  const numericId = Math.max(1, Math.min(17, Number.parseInt(ruleId, 10) || 1));

  useEffect(() => {
    let active = true;
    void loadGrammarRules().then((list) => {
      if (active) setRules(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPracticing(false);
  }, [numericId]);

  if (rules.length === 0) {
    return (
      <div className="dh-simple-card p-6 text-xs text-[#a8a2a3]">Loading rule {numericId}...</div>
    );
  }

  const rule = findGrammarRule(rules, numericId);
  const introNode = GRAMMAR_PATH_116.find(
    (node) => node.primaryRuleId === numericId && node.kind === "intro",
  );
  const introStageId = introNode?.stageId ?? 1;

  if (practicing) {
    return (
      <div className="dh-fade-up space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setPracticing(false)}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#a8a2a3] hover:text-[#f4f1f0]"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>
              Rule {rule.id}: {rule.titleEn}
            </span>
          </button>
          <span className="rounded-full border border-[#2b2728] bg-[#1b1819] px-3.5 py-1 text-xs font-bold text-[#2fd37a]">
            Rule {rule.id} of 17 · 5 items
          </span>
        </div>

        <StageStep6Grammar
          grammarStageId={introStageId}
          grammarRules={rules}
          grammarState={grammar}
          overrideKind="review"
          exerciseCount={5}
          onSaveGrammarProgress={updateGrammar}
          onRecordCounts={() => {}}
          onCompleteStep={() => setPracticing(false)}
        />
      </div>
    );
  }

  return (
    <div className="dh-fade-up space-y-6 pb-6">
      {/* Top Row: Rules 1..17 Selector Pills matching Grammar rule (1 of 17) screenshot */}
      <div className="flex flex-wrap gap-2" role="navigation" aria-label="Grammar rules 1 to 17">
        {Array.from({ length: 17 }, (_, i) => i + 1).map((id) => {
          const active = id === rule.id;
          return (
            <Link
              key={id}
              to="/grammar/rule/$id"
              params={{ id: String(id) }}
              aria-current={active ? "page" : undefined}
              className={`dh-simple-tabular flex size-10 items-center justify-center rounded-[12px] border text-xs font-extrabold transition-colors ${
                active
                  ? "border-[#2fd37a] bg-[#2fd37a] text-[#072213]"
                  : "border-[#2b2728] bg-[#1b1819] text-[#a8a2a3] hover:bg-[#231f21] hover:text-[#f4f1f0]"
              }`}
            >
              {id}
            </Link>
          );
        })}
      </div>

      {/* Main Split Rule Card */}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-start">
        <div className="space-y-4">
          <p className="text-xs font-semibold text-[#2fd37a]">Rule {rule.id} of 17</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#f4f1f0] sm:text-5xl">
            {rule.titleEn}
          </h1>
          {settings.showVerifiedArabic && rule.titleAr && (
            <p dir="rtl" className="dh-ar text-xl font-bold text-[#a8a2a3]">
              {rule.titleAr}
            </p>
          )}

          {/* Formula Chips */}
          <div className="flex flex-wrap gap-2 pt-1">
            {rule.formula.split("·").map((chunk, i) => (
              <span
                key={i}
                className={`rounded-[12px] px-4 py-2 text-xs font-bold ${
                  i === 0
                    ? "bg-[#2fd37a] text-[#072213]"
                    : "border border-[#2b2728] bg-[#1b1819] text-[#f4f1f0]"
                }`}
              >
                {chunk.trim()}
              </span>
            ))}
          </div>

          <p className="text-sm leading-relaxed text-[#a8a2a3]">{rule.usage}</p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPracticing(true)}
              className="dh-simple-btn dh-simple-btn-primary"
              dir={lang === "ar" ? "rtl" : "ltr"}
            >
              {pickUi(UI_STRINGS.grammar.start5Items, lang)}
            </button>
            <Link
              to="/grammar"
              className="dh-simple-btn dh-simple-btn-surface"
              dir={lang === "ar" ? "rtl" : "ltr"}
            >
              {pickUi(UI_STRINGS.session.back, lang)}
            </Link>
          </div>
        </div>

        {/* Right Card: Examples */}
        <div className="dh-simple-card space-y-3 p-5">
          <p className="text-xs font-semibold text-[#a8a2a3]">Examples</p>
          {rule.examples.map((ex, i) => (
            <div
              key={i}
              className="space-y-1 rounded-[12px] border border-[#2b2728] bg-[#0f0d0e] px-4 py-3"
            >
              <p className="text-sm font-bold text-[#f4f1f0]">{ex.en}</p>
              {settings.showVerifiedArabic && ex.ar && (
                <p dir="rtl" className="dh-ar text-xs text-[#2fd37a]">
                  {ex.ar}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Rule Pill */}
      <div className="flex justify-center pt-2">
        <span className="dh-simple-tabular rounded-full border border-[#2b2728] bg-[#1b1819] px-5 py-2 text-xs font-semibold text-[#f4f1f0]">
          Rule {rule.id} of 17
        </span>
      </div>
    </div>
  );
}
