import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const GrammarPathPage = lazy(() =>
  import("@/components/simple/GrammarPathPage").then((m) => ({
    default: m.GrammarPathPage,
  })),
);

export const Route = createFileRoute("/_authenticated/grammar/path")({
  head: () => ({
    meta: [{ title: "Grammar path — Daily Hour" }],
  }),
  component: () => (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <GrammarPathPage />
    </Suspense>
  ),
});
