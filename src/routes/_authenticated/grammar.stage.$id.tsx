import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const GrammarStagePage = lazy(() =>
  import("@/components/simple/GrammarStagePage").then((m) => ({
    default: m.GrammarStagePage,
  })),
);

export const Route = createFileRoute("/_authenticated/grammar/stage/$id")({
  head: () => ({
    meta: [{ title: "Grammar stage — Daily Hour" }],
  }),
  component: GrammarStageRoute,
});

function GrammarStageRoute() {
  const { id } = Route.useParams();
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <GrammarStagePage stageId={id} />
    </Suspense>
  );
}
