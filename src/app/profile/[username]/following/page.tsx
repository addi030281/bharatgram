
import { Suspense } from "react";
import FollowListPage from "../_components/FollowListPage";

export default function FollowingPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center">
          Loading following...
        </main>
      }
    >
      <FollowListPage listType="following" />
    </Suspense>
  );
}
