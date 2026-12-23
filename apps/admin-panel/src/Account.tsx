import { useMutation } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "./api";
import { useAuth } from "./auth";
import { Head } from "./components";

const PASSWORD_HINT =
  "At least 10 characters, with one capital letter and one number.";

/** Returns what is wrong with a new password, or an empty string. */
function passwordProblem(password: string, confirmation: string) {
  if (password.length < 10 || !/[A-Z]/.test(password) || !/[0-9]/.test(password))
    return PASSWORD_HINT;
  return password === confirmation ? "" : "The two passwords do not match.";
}

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="login">
      <section>
        <div className="brand">
          <span>G</span>
          <div>
            <strong>GYAMI Global</strong>
            <small>Control centre</small>
          </div>
        </div>
        <div>
          <small>MARKETPLACE OPERATIONS</small>
          <h1>
            Steward trust.
            <br />
            Scale impact.
          </h1>
          <p>
            Secure oversight for products, fulfilment, finance and customer
            experience.
          </p>
        </div>
      </section>
      {children}
    </div>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  autoComplete = "new-password",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: "new-password" | "current-password";
}) {
  return (
    <label>
      {label}
      <input
        type="password"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
      />
    </label>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const request = useMutation({
    mutationFn: () =>
      api.post<{ message: string; developmentResetUrl?: string }>(
        "/auth/admin/forgot-password",
        { email },
      ),
  });
  // Only test environments return the link; production sends it by email.
  const testUrl = request.data?.developmentResetUrl;
  return (
    <AuthShell>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          request.mutate();
        }}
      >
        <KeyRound />
        <h2>Forgot password</h2>
        <p>Enter your administrator email and we will send you a reset link.</p>
        <label>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
          />
        </label>
        {request.error && <span className="form-error" role="alert">{request.error.message}</span>}
        {request.data && <span className="form-success" role="status">{request.data.message}</span>}
        {testUrl && (
          <div className="demo-credentials" role="note">
            <strong>Test mode: no email is sent</strong>
            <Link to={`/reset-password${new URL(testUrl, window.location.origin).search}`}>Open the reset link</Link>
          </div>
        )}
        <button className="primary" disabled={request.isPending}>
          {request.isPending ? "Sending…" : request.data ? "Send again" : "Send reset link"}
        </button>
        <Link className="auth-link" to="/login">Back to sign in</Link>
      </form>
    </AuthShell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [problem, setProblem] = useState("");
  const { clear } = useAuth();
  const navigate = useNavigate();
  const reset = useMutation({
    mutationFn: () => api.post("/auth/reset-password", { token, password }),
    onSuccess: () => {
      clear("Password changed. Sign in with your new password.");
      void navigate("/login", { replace: true });
    },
  });
  const error = problem || reset.error?.message;
  return (
    <AuthShell>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const found = passwordProblem(password, confirmation);
          setProblem(found);
          if (!found) reset.mutate();
        }}
      >
        <KeyRound />
        <h2>Choose a new password</h2>
        {token ? (
          <>
            <p>{PASSWORD_HINT}</p>
            <PasswordField label="New password" value={password} onChange={setPassword} />
            <PasswordField label="Repeat new password" value={confirmation} onChange={setConfirmation} />
            {error && <span className="form-error" role="alert">{error}</span>}
            <button className="primary" disabled={reset.isPending}>
              {reset.isPending ? "Saving…" : "Save new password"}
            </button>
          </>
        ) : (
          <p>This reset link is incomplete. Open the full link from your email.</p>
        )}
        <Link className="auth-link" to="/forgot-password">Request a new link</Link>
      </form>
    </AuthShell>
  );
}

export function AccountPage() {
  const { session } = useAuth();
  return (
    <>
      <Head
        title="My account"
        subtitle={`Signed in as ${session?.user.email ?? "administrator"}`}
      />
      <div className="account-grid">
        <ChangeEmail />
        <ChangePassword />
      </div>
    </>
  );
}

function ChangeEmail() {
  const { updateEmail } = useAuth();
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [code, setCode] = useState("");
  const request = useMutation({
    mutationFn: () =>
      api.post<{ message: string; developmentCode?: string }>(
        "/auth/admin/email-change",
        { newEmail, currentPassword },
      ),
  });
  const confirm = useMutation({
    mutationFn: () =>
      api.post<{ message: string; email: string }>(
        "/auth/admin/email-change/confirm",
        { code },
      ),
    onSuccess: (result) => {
      updateEmail(result.email);
      setNewEmail("");
      setCurrentPassword("");
      setCode("");
      request.reset();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (request.data) confirm.mutate();
    else {
      confirm.reset();
      request.mutate();
    }
  };
  const error = confirm.error ?? request.error;
  return (
    <form className="card account-form" onSubmit={submit}>
      <h2>Change email</h2>
      {request.data ? (
        <>
          <p>{request.data.message}</p>
          {request.data.developmentCode && (
            <div className="demo-credentials" role="note">
              <strong>Test mode: no email is sent</strong>
              <span>{request.data.developmentCode}</span>
            </div>
          )}
          <label>
            6-digit code
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <p>We send a code to the new address to make sure it is yours.</p>
          <label>
            New email
            <input
              type="email"
              required
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              autoComplete="email"
            />
          </label>
          <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
        </>
      )}
      {error && <span className="form-error" role="alert">{error.message}</span>}
      {confirm.data && <span className="form-success" role="status">{confirm.data.message}</span>}
      <div className="account-actions">
        <button className="primary" disabled={request.isPending || confirm.isPending}>
          {request.data ? "Confirm new email" : request.isPending ? "Sending…" : "Send code"}
        </button>
        {request.data && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              request.reset();
              confirm.reset();
              setCode("");
            }}
          >
            Start again
          </button>
        )}
      </div>
    </form>
  );
}

function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [problem, setProblem] = useState("");
  const { clear } = useAuth();
  const change = useMutation({
    mutationFn: () =>
      api.post<{ message: string }>("/auth/admin/change-password", {
        currentPassword,
        newPassword,
        confirmNewPassword: confirmation,
      }),
    // Clearing the session sends the page back to sign in.
    onSuccess: (result) => clear(result.message),
  });
  const error = problem || change.error?.message;
  return (
    <form
      className="card account-form"
      onSubmit={(event) => {
        event.preventDefault();
        const found = passwordProblem(newPassword, confirmation);
        setProblem(found);
        if (!found) change.mutate();
      }}
    >
      <h2>Change password</h2>
      <p>{PASSWORD_HINT} You will sign in again afterwards.</p>
      <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
      <PasswordField label="New password" value={newPassword} onChange={setNewPassword} />
      <PasswordField label="Repeat new password" value={confirmation} onChange={setConfirmation} />
      {error && <span className="form-error" role="alert">{error}</span>}
      <div className="account-actions">
        <button className="primary" disabled={change.isPending}>
          {change.isPending ? "Saving…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
