
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

const OFFICIAL_ACCOUNT_ID =
  "438a3ca2-8c7a-4fc0-bf5f-4cee61f283d2";

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 3l18 18" />
      <path d="M10.6 10.6a2 2 0 002.8 2.8" />
      <path d="M9.9 5.2A10.8 10.8 0 0112 5c5 0 8.5 4.5 9.5 7-.4 1.1-1.2 2.3-2.3 3.4" />
      <path d="M6.2 6.2C3.8 7.7 2.4 10 2.5 12c1 2.5 4.5 7 9.5 7 1.5 0 2.8-.4 4-1.1" />
    </svg>
  ) : (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        setError(loginError.message);
        return;
      }

      const currentUser = data.user;

      if (!currentUser) {
        setError("Unable to identify your account. Please try again.");
        return;
      }

      // Official BharatGram account does not need to follow itself.
      if (currentUser.id === OFFICIAL_ACCOUNT_ID) {
        router.replace("/feed");
        router.refresh();
        return;
      }

      // Use the access token returned by this exact sign-in for the
      // onboarding lookup. This avoids a timing gap where the browser
      // client's cookie-backed session has not yet been applied to a
      // PostgREST request, which otherwise reaches RLS as anon.
      const accessToken = data.session?.access_token;

      if (!accessToken) {
        setError("Your login session could not be established. Please try again.");
        return;
      }

      const onboardingClient = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
          },
          global: {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        }
      );

      // Check permanent onboarding completion with the authenticated user token.
      const { data: completion, error: completionError } =
        await onboardingClient
          .from("onboarding_completions")
          .select("user_id")
          .eq("user_id", currentUser.id)
          .maybeSingle();

      if (completionError) {
        console.error("Onboarding check error:", completionError);

        await supabase.auth.signOut();

        setError(
          "We couldn't verify your onboarding status. Please try logging in again."
        );
        return;
      }

      setMessage("Login successful! Opening BharatGram...");

      if (completion) {
        router.replace("/feed");
      } else {
        router.replace("/follow-official");
      }

      router.refresh();
    } catch (error) {
      console.error("Login error:", error);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-gray-100 bg-white/95 p-8 shadow-xl backdrop-blur-md">

        <Link href="/" className="mb-8 block text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-gray-900">
            Bharat<span className="text-orange-500">Gram</span>
          </h1>

          <p className="mt-2 text-sm text-gray-500">
            Create · Share · Connect · Earn
          </p>
        </Link>

        <h2 className="text-2xl font-bold text-gray-900">
          Welcome back!
        </h2>

        <p className="mt-2 text-sm text-gray-500">
          Log in to continue to BharatGram.
        </p>

        <form onSubmit={handleLogin} className="mt-7 space-y-5">

          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Email address
            </label>

            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-semibold text-gray-700"
            >
              Password
            </label>

            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-gray-300 px-4 py-3 pr-12 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
              />

              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-gray-500 transition hover:bg-orange-50 hover:text-orange-600"
              >
                <EyeIcon visible={showPassword} />
              </button>
            </div>

            <div className="mt-3 text-right">
              <Link
                href="/forgot-password"
                className="text-sm font-semibold text-orange-600 hover:text-orange-700 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          {message && (
            <p
              role="status"
              className="rounded-xl bg-green-50 p-3 text-sm text-green-700"
            >
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-orange-500 px-4 py-3 font-bold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Logging in..." : "Log in"}
          </button>

        </form>

        <div className="mt-6 border-t border-gray-100 pt-6">
          <p className="text-center text-sm text-gray-600">
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="font-bold text-orange-600 hover:underline"
            >
              Join BharatGram
            </Link>
          </p>
        </div>

        <Link
          href="/"
          className="mt-5 block text-center text-sm text-gray-500 hover:text-gray-800"
        >
          Back to Home
        </Link>

      </div>
    </main>
  );
}
