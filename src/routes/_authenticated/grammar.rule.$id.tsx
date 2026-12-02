import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const GrammarRulePage = lazy(() =>
  import("@/components/simple/GrammarRulePage").then((m) => ({
    default: m.GrammarRulePage,
  })),
);

export const Route = createFileRoute("/_authenticated/grammar/rule/$id")({
  head: () => ({
    meta: [{ title: "Grammar rule — Daily Hour" }],
  }),
  component: GrammarRuleRoute,
});

function GrammarRuleRoute() {
  const { id } = Route.useParams();
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <GrammarRulePage ruleId={id} />
    </Suspense>
  );
}
