"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type ReferralRow = {
  id: string;
  username: string | null;
  full_name: string | null;
  status: "pending" | "qualified";
  created_at: string;
  qualified_at: string | null;
  reward_stars: number;
  reward_value_inr: number;
};

type ReferralDashboard = {
  referral_code: string;
  total_invites: number;
  successful_referrals: number;
  pending_referrals: number;
  total_stars: number;
  total_reward_inr: number;
  referrals: ReferralRow[];
};

export default function ProfessionalDashboardPage() {
  const router = useRouter();
  const [dashboard, setDashboard] = useState<ReferralDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [sharing, setSharing] = useState(false);

  const loadDashboard = useCallback(async () => {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      router.replace("/login");
      return;
    }

    const { data, error } = await supabase.rpc("get_my_referral_dashboard");
    if (error) {
      console.error("Referral dashboard load error:", error);
      setMessage("Referral rewards are not available yet. Please try again later.");
      setLoading(false);
      return;
    }

    setDashboard(data as ReferralDashboard);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const referralLink = useMemo(() => {
    if (!dashboard?.referral_code || typeof window === "undefined") return "";
    return `${window.location.origin}/refer/${dashboard.referral_code}`;
  }, [dashboard?.referral_code]);

  async function copyReferralLink() {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setMessage("Your referral link has been copied.");
    } catch {
      setMessage("Unable to copy automatically. Please select and copy the link.");
    }
  }

  async function shareReferralLink() {
    if (!referralLink) return;
    setSharing(true);
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Join me on BharatGram",
          text: "Join BharatGram. Complete your profile and publish your first post!",
          url: referralLink,
        });
      } else {
        await copyReferralLink();
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        setMessage("Sharing was not available on this device. You can copy the link instead.");
      }
    } finally {
      setSharing(false);
    }
  }

  if (loading) {
    return <main className="min-h-screen px-4 py-16 text-center text-sm text-slate-500">Loading your professional dashboard…</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-20 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Link href="/feed" className="text-xl font-black tracking-tight">
            <span className="text-orange-600">Bharat</span><span className="text-green-700">Gram</span>
          </Link>
          <Link href="/profile" className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">My profile</Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:py-10">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">Creator tools</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">Professional Dashboard</h1>
          <p className="mt-2 text-slate-600">Track your BharatGram invitations and referral rewards.</p>
        </div>

        {message && <div role="status" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">{message}</div>}

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold">Invite friends to BharatGram</h2>
              <p className="mt-1 text-sm text-slate-600">Share your personal link through WhatsApp, SMS or any app on your device.</p>
            </div>
            <button type="button" onClick={shareReferralLink} disabled={!referralLink || sharing} className="rounded-xl bg-green-700 px-5 py-3 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50">
              {sharing ? "Opening share options…" : "Share referral link"}
            </button>
          </div>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <input readOnly value={referralLink} aria-label="Your personal referral link" className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700" />
            <button type="button" onClick={copyReferralLink} disabled={!referralLink} className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50">Copy link</button>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Total invitations</p><p className="mt-2 text-3xl font-black">{dashboard?.total_invites ?? 0}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Successful referrals</p><p className="mt-2 text-3xl font-black text-green-700">{dashboard?.successful_referrals ?? 0}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Stars earned</p><p className="mt-2 text-3xl font-black text-amber-600">{dashboard?.total_stars ?? 0} ★</p><p className="mt-1 text-xs text-slate-500">5 stars per successful referral</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">Reward value</p><p className="mt-2 text-3xl font-black text-slate-900">₹{(dashboard?.total_reward_inr ?? 0).toLocaleString("en-IN")}</p><p className="mt-1 text-xs text-slate-500">₹5 per star</p></div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-xl font-bold">Referral activity</h2><p className="mt-1 text-sm text-slate-500">{dashboard?.pending_referrals ?? 0} pending qualification</p></div>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">5 ★ = ₹25</span>
          </div>
          {!dashboard?.referrals?.length ? (
            <div className="mt-6 rounded-2xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No referrals yet. Share your link to invite your first member.</div>
          ) : (
            <div className="mt-5 divide-y divide-slate-100">
              {dashboard.referrals.map((referral) => (
                <div key={referral.id} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="font-semibold">{referral.full_name || referral.username || "New BharatGram member"}</p><p className="text-xs text-slate-500">@{referral.username || "member"} · Joined {new Date(referral.created_at).toLocaleDateString("en-IN")}</p></div>
                  <div className="text-sm sm:text-right">
                    {referral.status === "qualified" ? <p className="font-bold text-green-700">Qualified · +5 ★ · ₹25</p> : <p className="font-semibold text-amber-700">Pending requirements</p>}
                    {referral.qualified_at && <p className="mt-1 text-xs text-slate-500">Qualified {new Date(referral.qualified_at).toLocaleDateString("en-IN")}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600">
          <h2 className="font-bold text-slate-900">How rewards are earned</h2>
          <p className="mt-2">A referral becomes successful only after the invited person verifies their email, completes their profile (full name, username, mobile number, profile photo and bio), and publishes at least one post.</p>
          <p className="mt-2">Each successful referral earns 5 stars. Each star is valued at ₹5, so one successful referral is worth ₹25.</p>
        </section>
      </div>
    </main>
  );
}
