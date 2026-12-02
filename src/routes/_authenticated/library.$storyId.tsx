import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const LibraryStoryPage = lazy(() =>
  import("@/components/simple/LibraryStoryPage").then((m) => ({
    default: m.LibraryStoryPage,
  })),
);

export const Route = createFileRoute("/_authenticated/library/$storyId")({
  head: () => ({
    meta: [{ title: "Story — Daily Hour" }],
  }),
  component: StoryRoute,
});

function StoryRoute() {
  const { storyId } = Route.useParams();
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <LibraryStoryPage storyId={storyId} />
    </Suspense>
  );
}
