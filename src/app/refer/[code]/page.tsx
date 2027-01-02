"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

export default function ReferralLandingPage() {
  const params = useParams<{ code: string }>();
  const code = typeof params.code === "string" ? params.code.toUpperCase() : "";
  const signupHref = code ? `/signup?ref=${encodeURIComponent(code)}` : "/signup";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
        <div className="bg-gradient-to-r from-orange-500 via-white to-green-600 px-7 py-9 text-center">
          <Link href="/" className="text-3xl font-black tracking-tight">
            <span className="text-orange-600">Bharat</span><span className="text-green-700">Gram</span>
          </Link>
          <p className="mt-3 text-sm font-semibold tracking-[0.18em] text-slate-700">CREATE • SHARE • CONNECT • EARN</p>
        </div>

        <div className="p-6 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">You have been invited</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">Join BharatGram</h1>
          <p className="mt-3 leading-7 text-slate-600">
            Create your account, share your first post and become part of the BharatGram community.
          </p>

          <section className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-sm font-bold uppercase tracking-wide text-amber-900">Referral reward rules</p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              The person who invited you can earn <strong>5 stars worth ₹25</strong> after you complete every requirement below.
            </p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-700">
              <li>Register a new BharatGram account.</li>
              <li>Verify your email address using the verification email.</li>
              <li>Complete your profile with your full name, username, mobile number, profile photo and bio.</li>
              <li>Publish at least one post on BharatGram.</li>
            </ol>
          </section>

          <section className="mt-6 space-y-2 text-sm leading-6 text-slate-600">
            <h2 className="font-bold text-slate-900">Programme terms</h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>A referral is counted as successful only after all four requirements above are completed.</li>
              <li>Only one referral reward can be issued for each new referred account.</li>
              <li>Self-referrals, duplicate accounts, fake registrations and activity intended to misuse the programme do not qualify.</li>
              <li>Referral rewards are credited to the referring member's BharatGram rewards balance after qualification is confirmed.</li>
              <li>The reward is 5 stars per successful referral. Each star is valued at ₹5, making the referral reward ₹25.</li>
            </ul>
          </section>

          <div className="mt-8 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
            <span className="font-semibold text-slate-900">Invitation code:</span> {code || "Not available"}
          </div>

          <Link
            href={signupHref}
            className="mt-6 flex w-full items-center justify-center rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-slate-700"
          >
            Create your BharatGram account
          </Link>
          <p className="mt-4 text-center text-xs leading-5 text-slate-500">
            Referral rewards are subject to verification of the requirements above. Signing up alone does not qualify as a successful referral.
          </p>
        </div>
      </div>
    </main>
  );
}
