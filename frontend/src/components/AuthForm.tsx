"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Layers, Eye, EyeOff, ArrowRight, Loader2 } from "lucide-react";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export default function AuthForm({
  mode,
}: {
  mode: "login" | "register";
}) {
  const router = useRouter();
  const isRegister = mode === "register";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/${mode}`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          isRegister
            ? { name, email, password }
            : { email, password }
        ),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Authentication failed.");
      }

      router.replace(isRegister ? "/login" : "/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-[#29313b] bg-[#10151b] px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/10";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0d1117] px-5 py-12 text-white">
      <div className="w-full max-w-[440px]">
        <div className="mb-10 flex items-center justify-center gap-3">
          <div className="rounded-xl bg-[#65e6b4] p-3 text-gray-950">
            <Layers size={27} />
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              DevTrack
            </h1>
            <p className="text-xs text-gray-400">
              Project workspace
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#29313b] bg-[#161b22] p-8 shadow-2xl">
          <h2 className="text-3xl font-semibold tracking-tight">
            {isRegister ? "Create your account." : "Welcome back."}
          </h2>

          <p className="mb-8 mt-3 text-sm leading-relaxed text-gray-400">
            {isRegister
              ? "Organize projects and manage issues with DevTrack."
              : "Sign in to manage your projects and issues."}
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            {isRegister && (
              <div>
                <label htmlFor="name" className="mb-2 block text-sm">
                  Full name
                </label>

                <input
                  id="name"
                  className={inputClass}
                  placeholder="Enter your name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={80}
                  required
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-2 block text-sm">
                Email address
              </label>

              <input
                id="email"
                type="email"
                className={inputClass}
                placeholder="you@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-sm">
                Password
              </label>

              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  className={`${inputClass} pr-12`}
                  placeholder="Enter your password"
                  autoComplete={
                    isRegister ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={isRegister ? 12 : 1}
                  maxLength={128}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

              {isRegister && (
                <p className="mt-2 text-xs text-gray-400">
                  Use at least 12 characters.
                </p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#65e6b4] py-3 font-semibold text-gray-950 transition hover:bg-[#84f0c8] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  {isRegister ? "Create account" : "Sign in"}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <p className="mt-7 text-center text-sm text-gray-400">
            {isRegister
              ? "Already have an account?"
              : "Don't have an account?"}{" "}

            <Link
              href={isRegister ? "/login" : "/register"}
              className="font-medium text-[#65e6b4] hover:underline"
            >
              {isRegister ? "Sign in" : "Create account"}
            </Link>
          </p>
        </div>

        <p className="mt-8 text-center text-xs text-gray-500">
          DevTrack · Project & Issue Management
        </p>
      </div>
    </main>
  );
}