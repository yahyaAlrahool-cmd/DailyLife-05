import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const StageReportPage = lazy(() =>
  import("@/components/simple/StageReportPage").then((m) => ({
    default: m.StageReportPage,
  })),
);

export const Route = createFileRoute("/_authenticated/learn/report/$sessionId")({
  head: () => ({
    meta: [{ title: "Stage report — Daily Hour" }],
  }),
  component: ReportRoute,
});

function ReportRoute() {
  const { sessionId } = Route.useParams();
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <StageReportPage sessionId={sessionId} />
    </Suspense>
  );
}
