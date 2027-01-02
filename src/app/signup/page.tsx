
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase";

const INSTAGRAM_URL = "https://www.instagram.com/bharatgram4india/";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setMessage("");
    setError("");

    const cleanUsername = username.trim().toLowerCase();

    if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
      setError(
        "Username must be 3–20 characters and contain only letters, numbers and underscores."
      );
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const {
        data: usernameAvailable,
        error: usernameCheckError,
      } = await supabase.rpc("is_username_available", {
        check_username: cleanUsername,
      });

      if (usernameCheckError) {
        setError(
          "Unable to check username availability. Please try again."
        );
        return;
      }

      if (!usernameAvailable) {
        setError(
          "This username is already taken. Please choose another."
        );
        return;
      }

      const referralCode = new URLSearchParams(window.location.search)
        .get("ref")
        ?.trim()
        .toUpperCase();

      const { data, error: signupError } =
        await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              username: cleanUsername,
              mobile_number: mobile.trim(),
              date_of_birth: dateOfBirth || "",
              ...(referralCode ? { referral_code: referralCode } : {}),
            },
          },
        });

      if (signupError) {
        const errorMessage = signupError.message.toLowerCase();

        if (
          errorMessage.includes("duplicate key") ||
          errorMessage.includes("profiles_username_unique")
        ) {
          setError(
            "This username has just been taken. Please choose another."
          );
        } else {
          setError(signupError.message);
        }
        return;
      }

      if (data.session) {
        setMessage(
          "Your BharatGram account has been created successfully. You can now log in."
        );
      } else {
        setMessage(
          "Registration successful! Please check your email and click the verification link to activate your BharatGram account."
        );
      }

      setFullName("");
      setUsername("");
      setEmail("");
      setMobile("");
      setDateOfBirth("");
      setPassword("");
      setConfirmPassword("");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100";

  const labelClass =
    "mb-2 block text-sm font-semibold text-slate-700";

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl border border-white/70 bg-white/90 p-7 shadow-xl backdrop-blur-md sm:p-10">

        <div className="text-center">
          <Link href="/" className="text-3xl font-black">
            <span className="text-orange-500">Bharat</span>
            <span className="text-green-600">Gram</span>
          </Link>

          <p className="mt-3 text-sm font-semibold tracking-wider text-slate-500">
            CREATE • SHARE • CONNECT • EARN
          </p>

          <h1 className="mt-8 text-3xl font-black text-slate-900">
            Create Your Account
          </h1>

          <p className="mt-2 text-slate-600">
            Join the BharatGram community.
          </p>
        </div>

        <form onSubmit={handleSignup} className="mt-8 space-y-5">

          <div>
            <label htmlFor="fullName" className={labelClass}>
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              placeholder="Enter your full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoComplete="name"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="username" className={labelClass}>
              Username
            </label>
            <input
              id="username"
              type="text"
              placeholder="Choose a username"
              value={username}
              onChange={(e) =>
                setUsername(e.target.value.toLowerCase())
              }
              required
              minLength={3}
              maxLength={20}
              pattern="[a-z0-9_]{3,20}"
              title="Use 3–20 letters, numbers or underscores."
              autoComplete="username"
              className={inputClass}
            />
            <p className="mt-2 text-xs text-slate-500">
              Use 3–20 characters: letters, numbers or underscores.
            </p>
          </div>

          <div>
            <label htmlFor="email" className={labelClass}>
              Email Address
            </label>
            <input
              id="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className={inputClass}
            />
          </div>

          {/* BharatGram Instagram invitation */}
          <div className="rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 via-white to-green-50 p-4">
            <div className="flex items-center gap-3">
              <Image
                src="/brand/icon%20logo.png.png"
                alt="BharatGram logo"
                width={52}
                height={52}
                className="h-13 w-13 shrink-0 rounded-xl object-cover shadow-sm"
              />

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900">
                  Stay connected with BharatGram
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  Follow our official Instagram account.
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  @bharatgram4india
                </p>
              </div>
            </div>

            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 via-pink-600 to-orange-500 px-4 py-3 text-sm font-bold text-white shadow-md transition hover:brightness-110"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="19"
                height="19"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <circle cx="18" cy="6" r="1" fill="currentColor" />
              </svg>
              Follow us on Instagram
            </a>

            <p className="mt-2 text-center text-xs text-slate-500">
              Opens our official Instagram profile in a new tab.
              Return here when you&apos;re ready to continue signup.
            </p>
          </div>

          <div>
            <label htmlFor="mobile" className={labelClass}>
              Mobile Number
            </label>
            <input
              id="mobile"
              type="tel"
              placeholder="Enter your mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              required
              autoComplete="tel"
              pattern="[0-9+\-\s()]{10,15}"
              title="Enter a valid mobile number."
              className={inputClass}
            />
            <p className="mt-2 text-xs text-slate-500">
              Mobile number is required. SMS verification is not enabled yet.
            </p>
          </div>

          <div>
            <label htmlFor="dateOfBirth" className={labelClass}>
              Date of Birth (Optional)
            </label>
            <input
              id="dateOfBirth"
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              autoComplete="bday"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="password" className={labelClass}>
              Password
            </label>
            <input
              id="password"
              type="password"
              placeholder="Create a password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className={inputClass}
            />
            <p className="mt-2 text-xs text-slate-500">
              Use at least 8 characters.
            </p>
          </div>

          <div>
            <label htmlFor="confirmPassword" className={labelClass}>
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              type="password"
              placeholder="Enter your password again"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              className={inputClass}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {message && (
            <div
              role="status"
              className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-orange-500 py-4 font-bold text-white shadow-md transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Creating Account..." : "Create Account"}
          </button>

        </form>

        <p className="mt-7 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-bold text-green-700 hover:underline"
          >
            Log in
          </Link>
        </p>

        <p className="mt-6 text-center text-xs text-slate-400">
          By joining BharatGram, you agree to our Terms of Service
          and Privacy Policy.
        </p>

      </div>
    </main>
  );
}
