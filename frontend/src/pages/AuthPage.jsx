import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ticket, ShieldCheck, User as UserIcon, MailCheck, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export default function AuthPage() {
  const { login, sendVerificationCode, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    password: "",
    role: "user",
    verificationCode: "",
  });
  const [verificationStep, setVerificationStep] = useState(false);
  const [verificationHint, setVerificationHint] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function updateField(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setVerificationStep(false);
    setVerificationHint("");
    updateField("verificationCode", "");
  }

  async function requestCode() {
    const data = await sendVerificationCode({
      email: form.email,
      username: form.username,
    });
    setVerificationStep(true);
    setVerificationHint(
      `Verification code sent to ${data?.email || form.email}. Check your inbox (and spam folder).`
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);

    try {
      if (mode === "login") {
        const loggedUser = await login({
          email: form.email,
          password: form.password,
        });
        navigate(loggedUser?.role === "admin" ? "/admin" : "/");
        return;
      }

      if (!verificationStep) {
        await requestCode();
        return;
      }

      const registeredUser = await register(form);
      navigate(registeredUser?.role === "admin" ? "/admin" : "/");
    } catch (err) {
      console.error("Authentication error:", err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResendCode() {
    setSubmitting(true);
    try {
      await requestCode();
    } catch (err) {
      console.error("Failed to resend code:", err);
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(email, password) {
    setForm((prev) => ({ ...prev, email, password }));
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white">
            <Ticket className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-white">
            {mode === "login"
              ? "Welcome back"
              : verificationStep
                ? "Verify your email"
                : "Create your account"}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {verificationStep && mode === "register"
              ? "Enter the 6-digit code sent to your email to complete registration."
              : "Book live concerts, conferences, sports, and theatre tickets."}
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => switchMode("login")}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              mode === "login"
                ? "bg-indigo-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => switchMode("register")}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              mode === "register"
                ? "bg-indigo-600 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Register
          </button>
        </div>

        {verificationHint && mode === "register" && verificationStep && (
          <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
            {verificationHint}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && !verificationStep && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">
                  Account Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateField("role", "user")}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition ${
                      form.role === "user"
                        ? "border-indigo-500 bg-indigo-500/15 text-white"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      <UserIcon className="h-4 w-4 text-indigo-400" />
                      User
                    </span>
                    <span className="text-xs text-slate-400">
                      Browse &amp; book tickets
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField("role", "admin")}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition ${
                      form.role === "admin"
                        ? "border-amber-500 bg-amber-500/15 text-white"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      <ShieldCheck className="h-4 w-4 text-amber-400" />
                      Admin
                    </span>
                    <span className="text-xs text-slate-400">
                      Create &amp; manage events
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => updateField("fullName", e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => updateField("username", e.target.value)}
                  placeholder="alexm"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
            </>
          )}

          {(mode === "login" || !verificationStep) && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={form.password}
                  onChange={(e) => updateField("password", e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
            </>
          )}

          {mode === "register" && verificationStep && (
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-300">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={form.verificationCode}
                  onChange={(e) =>
                    updateField("verificationCode", e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-center font-mono text-xl tracking-[0.4em] text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setVerificationStep(false);
                  }}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Edit details
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleResendCode}
                  className="font-medium text-indigo-400 hover:text-indigo-300 disabled:opacity-50"
                >
                  Resend code
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {mode === "register" && <MailCheck className="h-4 w-4" />}
            <span>
              {submitting
                ? "Please wait..."
                : mode === "login"
                  ? "Sign In"
                  : !verificationStep
                    ? "Send Verification Code"
                    : `Verify & Create ${form.role === "admin" ? "Admin" : "User"} Account`}
            </span>
          </button>
        </form>

        {mode === "login" && (
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-400">
            <p className="mb-2 font-semibold text-slate-300">
              Seeded Demo Login (requires <code className="text-slate-200">npm run seed</code>):
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillDemo("user@eventhub.dev", "User@123")}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-indigo-500"
              >
                Fill Demo User
              </button>
              <button
                type="button"
                onClick={() => fillDemo("admin@eventhub.dev", "Admin@123")}
                className="rounded-lg border border-amber-500/40 bg-slate-900 px-2.5 py-1 text-amber-300 hover:border-amber-400"
              >
                Fill Demo Admin
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
