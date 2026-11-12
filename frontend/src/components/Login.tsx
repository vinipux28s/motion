import { useState, type FormEvent } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-store";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function Login() {
  const login = useAuthStore((state) => state.login);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const normalizedUsername = username.trim();
    if (!normalizedUsername || !password) {
      setError("Enter your username and password.");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch(`${API_URL.replace(/\/$/, "")}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: normalizedUsername, password }),
      });

      if (response.status === 401 || response.status === 400) {
        setPassword("");
        setError("Invalid credentials. Check your username and password.");
        return;
      }

      if (response.status === 404) {
        setError("Development sign-in is unavailable on this server.");
        return;
      }

      if (response.status === 503) {
        setError("Development sign-in is not configured on this API.");
        return;
      }

      if (!response.ok) {
        setError("Unable to sign in. Try again in a moment.");
        return;
      }

      const result: unknown = await response.json();
      const token = typeof result === "object" && result !== null && "token" in result
        ? result.token
        : null;

      if (typeof token !== "string" || !token) {
        setError("The server returned an invalid sign-in response.");
        return;
      }

      login(token);
    } catch {
      setError("Unable to reach the Motion API. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-full w-full items-center justify-center overflow-y-auto bg-[var(--color-bg)] px-5 py-10">
      <section className="w-full max-w-[380px] rounded-[10px] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-md)] sm:p-8" aria-labelledby="login-title">
        <div className="mb-7 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-md bg-[var(--color-accent-muted)] text-[var(--color-accent)]" aria-hidden="true">
            <LockKeyhole size={18} strokeWidth={1.8} />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--color-text-secondary)]">MOTION</p>
            <p className="mt-0.5 text-xs text-[var(--color-text-tertiary)]">Technical Studio</p>
          </div>
        </div>

        <h1 id="login-title" className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--color-text)]">Sign in to your workspace</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--color-text-secondary)]">Use your Motion API development account to continue.</p>

        <form className="mt-7 space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="space-y-1.5">
            <label htmlFor="motion-username" className="text-xs font-medium text-[var(--color-text-secondary)]">Username</label>
            <input
              id="motion-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="studio-input w-full text-sm text-[var(--color-text)] outline-none transition-colors placeholder:text-[var(--color-text-tertiary)] focus:border-[var(--color-accent)]"
              placeholder="Your username"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="motion-password" className="text-xs font-medium text-[var(--color-text-secondary)]">Password</label>
            <input
              id="motion-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="studio-input w-full text-sm text-[var(--color-text)] outline-none transition-colors placeholder:text-[var(--color-text-tertiary)] focus:border-[var(--color-accent)]"
              placeholder="Your password"
            />
          </div>

          <div className="min-h-10" aria-live="polite">
            {error && <p className="text-sm leading-5 text-[var(--color-danger)]" role="alert">{error}</p>}
          </div>

          <Button type="submit" className="h-10 w-full gap-2" disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting ? "Signing in…" : "Sign in"}
            {!isSubmitting && <ArrowRight size={15} aria-hidden="true" />}
          </Button>
        </form>

        <p className="mt-6 border-t border-[var(--color-border-subtle)] pt-4 text-xs leading-5 text-[var(--color-text-tertiary)]">
          Development sign-in is available when the API runs in Development mode.
        </p>
      </section>
    </main>
  );
}
