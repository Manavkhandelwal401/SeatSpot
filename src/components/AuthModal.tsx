"use client";

import { useEffect, useRef, useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { AlertCircle, Loader2, Lock, X } from "lucide-react";
import { getFirebaseClientAuth, isFirebaseClientConfigured } from "@/lib/firebase/client";
import { validateEmail } from "@/lib/validation";

interface AuthModalProps {
  initialMode: "signin" | "signup";
  onClose: () => void;
}

function mapFirebaseAuthError(code: string | undefined): string {
  switch (code) {
    case "auth/operation-not-allowed":
    case "auth/configuration-not-found":
      return "Email/Password sign-in activates once Email/Password is enabled in Firebase Console. You can book as a guest right now without an account.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Incorrect email address or password.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment before trying again.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase Auth. Please check your connection and try again.";
    default:
      return "Unable to complete authentication. Please verify your details and try again.";
  }
}

export function AuthModal({ initialMode, onClose }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const emailInputRef = useRef<HTMLInputElement>(null);
  const clientConfigured = isFirebaseClientConfigured();

  useEffect(() => {
    emailInputRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const nextEmailError = validateEmail(email);
    const nextPasswordError = !password
      ? "Password is required."
      : mode === "signup" && password.length < 6
        ? "Password must be at least 6 characters."
        : null;

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) {
      return;
    }

    const auth = getFirebaseClientAuth();
    if (!auth) {
      setFormError(
        "Firebase client configuration is missing. Email/Password accounts require NEXT_PUBLIC_FIREBASE_* environment variables; guest booking works immediately without signing in."
      );
      return;
    }

    setSubmitting(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signin") {
        await signInWithEmailAndPassword(auth, normalizedEmail, password);
      } else {
        await createUserWithEmailAndPassword(auth, normalizedEmail, password);
      }
      onClose();
    } catch (err: unknown) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : undefined;
      setFormError(mapFirebaseAuthError(code));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-semibold text-slate-900">
              {mode === "signin" ? "Sign in to SeatSpot" : "Create a SeatSpot account"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Optional Email/Password account to sync reservations across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {!clientConfigured && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              Firebase client keys are not configured yet. Live sign-in activates once Firebase
              client credentials and Email/Password auth are enabled in Firebase Console — guest
              booking works immediately without signing in.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700">
              Email address
            </label>
            <input
              ref={emailInputRef}
              id="auth-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              aria-invalid={Boolean(emailError)}
              aria-describedby={emailError ? "auth-email-error" : undefined}
              className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                emailError ? "border-rose-400 bg-rose-50/40" : "border-slate-300 bg-white"
              }`}
              placeholder="you@example.com"
            />
            {emailError && (
              <p id="auth-email-error" className="mt-1.5 text-xs font-medium text-rose-600">
                {emailError}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? "auth-password-error" : undefined}
              className={`mt-1.5 w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 shadow-2xs transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-600 ${
                passwordError ? "border-rose-400 bg-rose-50/40" : "border-slate-300 bg-white"
              }`}
              placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
            />
            {passwordError && (
              <p id="auth-password-error" className="mt-1.5 text-xs font-medium text-rose-600">
                {passwordError}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Handled directly by Firebase Auth. SeatSpot never stores your password.</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {submitting
              ? mode === "signin"
                ? "Signing in…"
                : "Creating account…"
              : mode === "signin"
                ? "Sign In"
                : "Create Account"}
          </button>
        </form>

        <div className="mt-4 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          {mode === "signin" ? (
            <>
              Need an account?{" "}
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode("signup");
                  setFormError(null);
                  setEmailError(null);
                  setPasswordError(null);
                }}
                className="font-semibold text-indigo-600 hover:text-indigo-700 focus:outline-none focus-visible:underline"
              >
                Create one
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode("signin");
                  setFormError(null);
                  setEmailError(null);
                  setPasswordError(null);
                }}
                className="font-semibold text-indigo-600 hover:text-indigo-700 focus:outline-none focus-visible:underline"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
