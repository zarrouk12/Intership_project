/**
 * Connexion. Les comptes proposés viennent de `/auth/demo-accounts`, qui n'existe qu'en
 * mode démonstration : aucun compte n'est écrit ici, et le bloc disparaît en production.
 */
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { IconCross, IconEye, IconEyeOff } from "@/components/Icons";
import { ErrorState } from "@/components/ui";
import { useAuth } from "./auth";
import { useDemoAccounts } from "./queries";

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <IconCross size={18} />
      </span>
      Medicacom AOI
    </div>
  );
}

function DemoAccounts({ onPick }: { onPick: (email: string, password: string) => void }) {
  const { data } = useDemoAccounts();
  if (!data?.accounts.length) return null;
  return (
    <details className="login-demo">
      <summary>Essayer avec un compte de démonstration</summary>
      <ul>
        {data.accounts.map((account) => (
          <li key={account.email}>
            <button type="button" onClick={() => onPick(account.email, data.password ?? "")}>
              {account.role_label}
              <span>
                {account.full_name}, {account.departments.join(", ") || account.scope_label.toLowerCase()}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default function Login() {
  const { user, login } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    document.title = "Connexion | Medicacom AOI";
  }, []);

  const from = (location.state as { from?: { pathname: string; search: string } } | null)?.from;
  if (user) return <Navigate to={from ? from.pathname + from.search : "/"} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await login(email.trim(), password);
    } catch (failure) {
      setError(failure);
      setPending(false);
    }
  }

  return (
    <div className="login">
      <aside className="login-aside">
        <Brand />
        <div>
          <p>Chaque projet IA, de l'idée à la valeur mesurée.</p>
          <p>
            Les départements déposent leurs besoins, la plateforme les qualifie et les classe, le comité
            tranche, et les gains se vérifient sur des indicateurs.
          </p>
        </div>
        <ol className="login-steps">
          {["Qualification", "Cadrage", "POC", "Pilote", "Production"].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <span>Medicacom, transformation des organisations pharmaceutiques</span>
      </aside>

      <main className="login-form">
        <Brand />
        <h1>Connexion</h1>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input
              id="email"
              className="input"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <div className="password">
              <input
                id="password"
                className="input"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="icon-button"
                onClick={() => setVisible(!visible)}
                aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {visible ? <IconEyeOff size={18} /> : <IconEye size={18} />}
              </button>
            </div>
          </div>
          {error != null && <ErrorState error={error} />}
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Connexion en cours" : "Se connecter"}
          </button>
        </form>
        <p className="login-help">
          Mot de passe oublié ? L'administrateur de votre organisation peut vous en donner un nouveau.
        </p>
        <DemoAccounts
          onPick={(pickedEmail, pickedPassword) => {
            setEmail(pickedEmail);
            setPassword(pickedPassword);
            setError(null);
          }}
        />
      </main>
    </div>
  );
}
