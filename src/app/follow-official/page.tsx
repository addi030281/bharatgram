"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

const OFFICIAL_ACCOUNT_ID =
  "438a3ca2-8c7a-4fc0-bf5f-4cee61f283d2";

export default function FollowOfficialPage() {
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [following, setFollowing] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function checkOnboarding() {
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          router.replace("/login");
          return;
        }

        const currentUser = authData.user;

        // The official account does not need to follow itself.
        if (currentUser.id === OFFICIAL_ACCOUNT_ID) {
          router.replace("/feed");
          return;
        }

        const { data: completion, error: completionError } =
          await supabase
            .from("onboarding_completions")
            .select("user_id")
            .eq("user_id", currentUser.id)
            .maybeSingle();

        if (completionError) throw completionError;

        if (completion) {
          router.replace("/feed");
          return;
        }

        const { data: existingFollow, error: followError } =
          await supabase
            .from("follows")
            .select("id")
            .eq("follower_id", currentUser.id)
            .eq("following_id", OFFICIAL_ACCOUNT_ID)
            .maybeSingle();

        if (followError) throw followError;

        if (existingFollow) {
          const { error: rpcError } = await supabase.rpc(
            "complete_official_follow_onboarding"
          );

          if (rpcError) throw rpcError;

          router.replace("/feed");
          return;
        }
      } catch (err) {
        console.error("Onboarding check error:", err);

        if (active) {
          setError(
            "We couldn't check your onboarding status. Please refresh and try again."
          );
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    checkOnboarding();

    return () => {
      active = false;
    };
  }, [router]);

  async function handleFollow() {
    setBusy(true);
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        router.replace("/login");
        return;
      }

      const currentUser = authData.user;

      if (currentUser.id === OFFICIAL_ACCOUNT_ID) {
        router.replace("/feed");
        return;
      }

      const { error: followError } = await supabase
        .from("follows")
        .insert({
          follower_id: currentUser.id,
          following_id: OFFICIAL_ACCOUNT_ID,
        });

      // An existing relationship is also acceptable.
      if (followError && followError.code !== "23505") {
        throw followError;
      }

      setFollowing(true);

      const { error: completionError } = await supabase.rpc(
        "complete_official_follow_onboarding"
      );

      if (completionError) throw completionError;

      setCompleted(true);
    } catch (err) {
      console.error("Official follow error:", err);

      setError(
        "We couldn't complete this step. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-orange-50 via-white to-green-50 px-4">
        <p className="text-sm font-medium text-gray-600">
          Preparing your BharatGram experience...
        </p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-orange-50 via-white to-green-50 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-white bg-white/95 p-7 text-center shadow-xl backdrop-blur-md sm:p-9">

        <div className="mb-6 flex justify-center">
          <Image
            src="/brand/icon%20logo.png.png"
            alt="BharatGram logo"
            width={90}
            height={90}
            priority
            className="rounded-2xl"
          />
        </div>

        <p className="text-sm font-bold uppercase tracking-widest text-orange-600">
          Welcome to BharatGram
        </p>

        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-gray-900">
          Join our official community
        </h1>

        <p className="mt-3 text-sm leading-6 text-gray-600">
          Follow the official BharatGram account to complete
          your onboarding and unlock your community experience.
        </p>

        <div className="mt-7 rounded-2xl border border-gray-200 bg-gray-50 p-5">

          <div className="flex flex-col items-center">

            <Image
              src="/brand/icon%20logo.png.png"
              alt="BharatGram official account"
              width={76}
              height={76}
              className="rounded-full border-4 border-white shadow-md"
            />

            <h2 className="mt-4 text-xl font-bold text-gray-900">
              BharatGram
            </h2>

            <p className="mt-1 text-sm font-semibold text-orange-600">
              @bharatgramofficial
            </p>

            <p className="mt-3 text-sm text-gray-500">
              Create · Share · Connect · Earn
            </p>

            <Link
              href="/profile/bharatgramofficial"
              className="mt-3 text-sm font-semibold text-green-700 hover:underline"
            >
              View official profile
            </Link>

          </div>
        </div>

        {completed ? (
          <div className="mt-7 space-y-4">

            <div className="rounded-xl bg-green-50 p-4">
              <p className="font-bold text-green-800">
                You&apos;re now part of the BharatGram community!
              </p>
              <p className="mt-1 text-sm text-green-700">
                Your follow and onboarding completion have been saved.
              </p>
            </div>

            <button
              type="button"
              onClick={() => router.replace("/feed")}
              className="w-full rounded-xl bg-green-700 px-5 py-3.5 font-bold text-white transition hover:bg-green-800"
            >
              Continue to BharatGram
            </button>

          </div>
        ) : (
          <div className="mt-7 space-y-4">

            <button
              type="button"
              onClick={handleFollow}
              disabled={busy || following}
              className="w-full rounded-xl bg-orange-500 px-5 py-3.5 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy
                ? "Completing..."
                : "Follow Official BharatGram"}
            </button>

            <p className="text-xs leading-5 text-gray-500">
              This is a required in-app onboarding step.
              Your follow will be saved to your BharatGram account.
            </p>

          </div>
        )}

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <div className="mt-7 border-t border-gray-100 pt-5">
          <p className="text-xs text-gray-400">
            BharatGram · Create | Share | Connect | Earn
          </p>
        </div>

      </div>
    </main>
  );
}