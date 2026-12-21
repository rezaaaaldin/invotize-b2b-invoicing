"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, Eye, EyeOff, Sparkles } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid email or password.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not launch demo workspace.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while opening demo workspace.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f6f8] p-4 sm:p-8">
      <div className="grid w-full max-w-[1040px] overflow-hidden rounded-[32px] border border-black/[0.06] bg-white shadow-[0_24px_64px_rgba(17,18,20,0.08)] lg:grid-cols-12">
        {/* Left: Serene Sign-In Form */}
        <div className="flex flex-col justify-between p-8 sm:p-12 lg:col-span-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111214] text-white">
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 17L12 5l7 12" />
                  <path d="M8.5 14h7" />
                </svg>
              </span>
              <span className="text-lg font-medium tracking-tight text-[#111214]">
                invotize<span className="font-light text-[#8b909a]">.id</span>
              </span>
            </div>

            <h1 className="mt-10 text-3xl font-light tracking-tight text-[#111214]">
              Welcome back
            </h1>
            <p className="mt-2 text-sm text-[#6b707a]">
              Sign in to track estimates, down payment milestones, and client payment velocity.
            </p>

            {/* Primary Sign-In Form (modern-web-guidance: autofill-sign-in-form) */}
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-medium text-[#5c6068]"
                >
                  Work email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="noor@invotize.id"
                  className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-3 text-sm text-[#111214] outline-none transition focus:border-[#111214] focus:bg-white"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-xs font-medium text-[#5c6068]"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] py-3 pl-4 pr-11 text-sm text-[#111214] outline-none transition focus:border-[#111214] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[#6b707a] transition hover:text-[#111214]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
                >
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={loading || demoLoading}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#111214] px-6 py-3.5 text-sm font-medium text-white transition hover:bg-[#23252a] disabled:opacity-60"
              >
                {loading ? "Signing in..." : "Sign In"}
                <ArrowUpRight className="h-4 w-4" />
              </button>
            </form>

            {/* 1-Click Portfolio Demo Access */}
            <div className="mt-6 border-t border-black/[0.06] pt-6">
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={loading || demoLoading}
                className="flex w-full items-center justify-between rounded-2xl border border-black/[0.08] bg-[#f5f6f8] px-4 py-3.5 text-left transition hover:border-[#111214]/30 hover:bg-white disabled:opacity-60"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111214] text-white">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-sm font-medium text-[#111214]">
                      {demoLoading
                        ? "Preparing Demo Workspace..."
                        : "Try 1-Click Demo Workspace"}
                    </div>
                    <div className="text-xs text-[#6b707a]">
                      12 months of IDR invoices, DP schedules & Grade A–C clients
                    </div>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#111214]" />
              </button>
            </div>
          </div>

          <p className="mt-8 text-center text-xs text-[#6b707a]">
            New to Invotize?{" "}
            <Link
              href="/register"
              className="font-medium text-[#111214] underline underline-offset-4"
            >
              Create account
            </Link>
          </p>
        </div>

        {/* Right: Obsidian + Atmospheric Mist Preview Card (ideas-2.png signature) */}
        <div className="hidden flex-col justify-between bg-[#0b0c0e] p-10 text-white lg:col-span-6 lg:flex">
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 text-xs text-white/75">
              Revenue Intelligence · IDR
            </span>
            <span className="text-xs text-white/45">Fullstack Portfolio</span>
          </div>

          <div className="space-y-4">
            <div className="inv-mist-hero p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium tracking-wide text-white/80">
                  SMART DP RECOMMENDATION
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111214]">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-4 text-lg font-light leading-snug text-white">
                CV Sinar Abadi averages 19 days to settle (Grade C). Invotize automatically suggests a 50% Down Payment before work begins.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="inv-mist-teal rounded-[22px] p-5">
                <div className="text-xs text-white/65">DP Milestones</div>
                <div className="mt-3 text-3xl font-light tabular-nums">30 / 40 / 30</div>
                <div className="mt-1 text-xs text-white/55">Zero-drift Rupiah split</div>
              </div>
              <div className="inv-mist-sage rounded-[22px] p-5">
                <div className="text-xs text-white/65">Collection Health</div>
                <div className="mt-3 text-3xl font-light tabular-nums">84 / 100</div>
                <div className="mt-1 text-xs text-white/55">Real-time SQLite ledger</div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-5 text-xs text-white/45">
            <span>Estimates → DP Invoices → Speed Scores</span>
            <span>invotize.id</span>
          </div>
        </div>
      </div>
    </div>
  );
}
