import { Suspense } from "react";
import FollowListPage from "../_components/FollowListPage";

export default function FollowersPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center">
          Loading followers...
        </main>
      }
    >
      <FollowListPage listType="followers" />
    </Suspense>
  );
}