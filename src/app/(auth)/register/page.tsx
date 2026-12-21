"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUpRight, Eye, EyeOff } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, companyName, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed.");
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f6f8] p-4 sm:p-8">
      <div className="w-full max-w-[520px] rounded-[32px] border border-black/[0.06] bg-white p-8 shadow-[0_24px_64px_rgba(17,18,20,0.08)] sm:p-12">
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

        <h1 className="mt-8 text-3xl font-light tracking-tight text-[#111214]">
          Create your workspace
        </h1>
        <p className="mt-2 text-sm text-[#6b707a]">
          Start managing IDR quotes, down payment milestones, and client speed scores.
        </p>

        {/* Sign-Up Form (modern-web-guidance: autofill-sign-up-form) */}
        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div>
            <label
              htmlFor="register-name"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Full name
            </label>
            <input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ayu Rahmawati"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-3 text-sm text-[#111214] outline-none transition focus:border-[#111214] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="register-company"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Company or studio name
            </label>
            <input
              id="register-company"
              name="organization"
              type="text"
              autoComplete="organization"
              enterKeyHint="next"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="PT Karya Kreatif Digital"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-3 text-sm text-[#111214] outline-none transition focus:border-[#111214] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Work email
            </label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ayu@karyakreatif.id"
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f8f9fb] px-4 py-3 text-sm text-[#111214] outline-none transition focus:border-[#111214] focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="mb-1.5 block text-xs font-medium text-[#5c6068]"
            >
              Password (min. 8 characters)
            </label>
            <div className="relative">
              <input
                id="register-password"
                name="new-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                enterKeyHint="done"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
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
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#111214] px-6 py-3.5 text-sm font-medium text-white transition hover:bg-[#23252a] disabled:opacity-60"
          >
            {loading ? "Creating account..." : "Create account"}
            <ArrowUpRight className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-7 text-center text-xs text-[#6b707a]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[#111214] underline underline-offset-4"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
