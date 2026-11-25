import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/auth-store";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function Login() {
  const login = useAuthStore((state) => state.login);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState<"username" | "password" | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  function showFieldError(field: "username" | "password", message: string) {
    setError(message);
    setInvalidField(field);
    (field === "username" ? usernameRef : passwordRef).current?.focus();
  }

  function switchMode() {
    setIsSignUp(!isSignUp);
    setPassword("");
    setShowPassword(false);
    setError("");
    setInvalidField(null);
    usernameRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    const normalizedUsername = username.trim();
    if (!normalizedUsername || normalizedUsername.length > 320) {
      showFieldError("username", isSignUp ? "Enter your email address (up to 320 characters)." : "Enter your email or username (up to 320 characters).");
      return;
    }
    if (isSignUp && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedUsername)) {
      showFieldError("username", "Enter a valid email address, such as you@example.com.");
      return;
    }
    if (!password || password.length > 128 || (isSignUp && password.length < 8)) {
      showFieldError("password", isSignUp ? "Use a password with 8–128 characters." : "Enter your password (up to 128 characters).");
      return;
    }

    setError("");
    setInvalidField(null);
    submittingRef.current = true;
    setIsSubmitting(true);

    try {
      const response = await fetch(`${API_URL.replace(/\/$/, "")}/api/auth/${isSignUp ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isSignUp ? { email: normalizedUsername, password } : { username: normalizedUsername, password }),
        signal: AbortSignal.timeout(15000),
      });

      if (response.status === 409 && isSignUp) {
        showFieldError("username", "An account with this email already exists. Sign in instead.");
        return;
      }
      if (response.status === 401) {
        showFieldError("password", "Invalid credentials. Check your email or username and password.");
        return;
      }
      if (response.status === 400) {
        setError("Check your details and try again. New passwords must have 8–128 characters.");
        return;
      }
      if (response.status === 429) {
        setError("Too many attempts. Wait a minute and try again.");
        return;
      }
      if (response.status === 404 && isSignUp) {
        setError("Account creation is unavailable on this server. Update the Motion API and try again.");
        return;
      }
      if (!response.ok) {
        setError(isSignUp ? "Unable to create your account. Try again in a moment." : "Unable to sign in. Try again in a moment.");
        return;
      }

      const result: unknown = await response.json();
      const token = typeof result === "object" && result !== null && "token" in result
        ? result.token
        : null;

      if (typeof token !== "string" || !token) {
        setError("The server returned an invalid sign-in response. Try signing in again.");
        return;
      }

      login(token);
    } catch {
      setError("Unable to reach the Motion API. Check your connection and try again. If you just created an account, try signing in.");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <main className="flex h-full w-full items-start justify-center overflow-y-auto bg-[var(--color-bg)] px-5 py-10">
      <section className="my-auto w-full max-w-[380px] rounded-[10px] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-7 shadow-[var(--shadow-md)] sm:p-8" aria-labelledby="login-title">
        <div className="mb-7 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-md bg-[var(--color-accent-muted)] text-[var(--color-accent)]" aria-hidden="true">
            <LockKeyhole size={18} strokeWidth={1.8} />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--color-text-secondary)]">MOTION</p>
            <p className="mt-0.5 text-xs text-[var(--color-text-tertiary)]">Technical Studio</p>
          </div>
        </div>

        <h1 id="login-title" className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--color-text)]">{isSignUp ? "Create your Motion account" : "Sign in to your workspace"}</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--color-text-secondary)]">{isSignUp ? "Start writing with just an email and password." : "Welcome back. Sign in to continue writing."}</p>

        <form className="mt-7 space-y-4" onSubmit={handleSubmit} noValidate>
          <div className="space-y-1.5">
            <label htmlFor="motion-username" className="text-xs font-medium text-[var(--color-text-secondary)]">{isSignUp ? "Email" : "Email or username"}</label>
            <input
              id="motion-username"
              ref={usernameRef}
              name={isSignUp ? "email" : "username"}
              type={isSignUp ? "email" : "text"}
              maxLength={320}
              aria-invalid={invalidField === "username"}
              aria-describedby={invalidField === "username" ? "auth-error" : undefined}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              readOnly={isSubmitting}
              value={username}
              onChange={(event) => { setUsername(event.target.value); setError(""); setInvalidField(null); }}
              className="studio-input w-full text-sm text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus-visible:outline-offset-2 transition-colors placeholder:text-[var(--color-text-tertiary)] focus:border-[var(--color-accent)]"
              placeholder={isSignUp ? "you@example.com" : "Email or username"}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="motion-password" className="text-xs font-medium text-[var(--color-text-secondary)]">Password</label>
            <div className="relative">
              <input
                id="motion-password"
                ref={passwordRef}
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                minLength={isSignUp ? 8 : undefined}
                maxLength={128}
                aria-invalid={invalidField === "password"}
                aria-describedby={[isSignUp ? "password-help" : "", invalidField === "password" ? "auth-error" : ""].filter(Boolean).join(" ") || undefined}
                required
                readOnly={isSubmitting}
                value={password}
                onChange={(event) => { setPassword(event.target.value); setError(""); setInvalidField(null); }}
                className="studio-input w-full pr-11 text-sm text-[var(--color-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] focus-visible:outline-offset-2 transition-colors placeholder:text-[var(--color-text-tertiary)] focus:border-[var(--color-accent)]"
                placeholder={isSignUp ? "Create a password" : "Your password"}
              />
              <Button type="button" disabled={isSubmitting} variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </Button>
            </div>
            {isSignUp && <p id="password-help" className="text-xs leading-5 text-[var(--color-text-secondary)]">Use 8–128 characters.</p>}
          </div>

          <div className="min-h-10" aria-live="polite">
            {error && <p id="auth-error" className="text-sm leading-5 text-[var(--color-danger)]" role="alert">{error}</p>}
          </div>

          <Button type="submit" className="h-10 w-full gap-2" disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting ? (isSignUp ? "Creating account…" : "Signing in…") : (isSignUp ? "Create account" : "Sign in")}
            {!isSubmitting && <ArrowRight size={15} aria-hidden="true" />}
          </Button>
        </form>

        <p className="mt-6 border-t border-[var(--color-border-subtle)] pt-4 text-xs leading-5 text-[var(--color-text-tertiary)]">
          {isSignUp ? "Already have an account?" : "New to Motion?"}{" "}
          <Button type="button" variant="link" className="h-auto p-0 text-xs" disabled={isSubmitting} onClick={switchMode}>
            {isSignUp ? "Sign in" : "Create an account"}
          </Button>
        </p>
      </section>
    </main>
  );
}
