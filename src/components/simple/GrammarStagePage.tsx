import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { GrammarRule } from "@/lib/simple/schemas";
import { loadGrammarRules } from "@/lib/simple/data";
import { getGrammarStageNode } from "@/lib/simple/grammar-path";
import { useSimpleStore } from "@/lib/simple/store/useSimpleStore";
import { StageStep6Grammar } from "@/components/simple/stage/StageStep6Grammar";

export function GrammarStagePage({ stageId }: { stageId: string }) {
  const navigate = useNavigate();
  const { grammar, updateGrammar } = useSimpleStore();
  const [rules, setRules] = useState<GrammarRule[]>([]);

  const numericId = Math.max(1, Math.min(116, Number.parseInt(stageId, 10) || 1));
  const node = getGrammarStageNode(numericId);

  useEffect(() => {
    let active = true;
    void loadGrammarRules().then((list) => {
      if (active) setRules(list);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="dh-fade-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/grammar/path"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#a8a2a3] hover:text-[#f4f1f0]"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Grammar path (116 stages)</span>
        </Link>
        <span className="rounded-full border border-[#2b2728] bg-[#1b1819] px-3.5 py-1 text-xs font-bold text-[#2fd37a]">
          Stage {node.stageId} of 116 · {node.label}
        </span>
      </div>

      {rules.length === 0 ? (
        <div className="dh-simple-card p-6 text-xs text-[#a8a2a3]">
          Loading grammar stage {node.stageId}...
        </div>
      ) : (
        <StageStep6Grammar
          grammarStageId={node.stageId}
          grammarRules={rules}
          grammarState={grammar}
          onSaveGrammarProgress={updateGrammar}
          onRecordCounts={() => {}}
          onCompleteStep={() => {
            if (node.stageId < 116) {
              void navigate({
                to: "/grammar/stage/$id",
                params: { id: String(node.stageId + 1) },
              });
            } else {
              void navigate({ to: "/grammar/path" });
            }
          }}
        />
      )}
    </div>
  );
}
