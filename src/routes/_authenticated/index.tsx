import { Suspense, lazy } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoadingRecords, MissingRecords, RecordsError } from "@/components/data/QueryStates";
import { TodaySkeleton } from "@/components/path/PathSkeletons";
import { isLearningPathEnabled } from "@/services/learningPath";
import { accountOptions, summaryOptions } from "@/services/queries";

const TodayDashboard = lazy(() =>
  import("@/components/today/TodayDashboard").then((m) => ({ default: m.TodayDashboard })),
);

export const Route = createFileRoute("/_authenticated/")({
  beforeLoad: () => {
    throw redirect({ to: "/learn" });
  },
  loader: async () => {
    return;
  },
  pendingComponent: LoadingRecords,
  errorComponent: RecordsError,
  notFoundComponent: MissingRecords,
  head: () => ({
    meta: [
      { title: "Today — Daily Hour" },
      {
        name: "description",
        content:
          "Your daily English plan: one focused session of listening, reading, words, speaking and writing.",
      },
      { property: "og:title", content: "Today — Daily Hour" },
      { property: "og:description", content: "Your daily English plan in one focused hour." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IndexPage,
});

function IndexPage() {
  return (
    <Suspense fallback={<TodaySkeleton />}>
      <TodayDashboard />
    </Suspense>
  );
}
