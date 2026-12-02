import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const PlanPage = lazy(() =>
  import("@/components/simple/PlanPage").then((m) => ({ default: m.PlanPage })),
);

export const Route = createFileRoute("/_authenticated/plan")({
  head: () => ({
    meta: [{ title: "Weekly routine — Daily Hour" }],
  }),
  component: () => (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <PlanPage />
    </Suspense>
  ),
});
