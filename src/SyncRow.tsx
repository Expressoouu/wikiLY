import { useState } from "react";
import { useObservable } from "dexie-react-hooks";
import { db, syncEnabled } from "./db";

/** Sign in/out of Dexie Cloud; says why it is off in local-only mode. */
export function SyncRow() {
  const user = useObservable(db.cloud.currentUser);
  const [email, setEmail] = useState("");
  if (!syncEnabled) return <div className="empty">Sync is off: set VITE_DEXIE_CLOUD_URL in .env.local and restart the dev server.</div>;

  if (user?.isLoggedIn) {
    return (
      <div className="day-head">
        <span className="mono-label">Synced · {user.email}</span>
        <button className="mono-btn mono-btn--outline mono-btn--sm" onClick={() => db.cloud.logout()}>Sign out</button>
      </div>
    );
  }

  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  // Dexie emails a one-time code to this address and asks for it in its own dialog.
  const login = () => valid && db.cloud.login({ email: email.trim() });
  return (
    <form className="lock-form" onSubmit={(e) => { e.preventDefault(); login(); }}>
      <input
        className="mono-input"
        type="email"
        inputMode="email"
        autoComplete="email"
        aria-label="Email"
        placeholder="Email to sync with"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <button className="mono-btn mono-btn--default" type="submit" disabled={!valid}>Sign in to sync</button>
    </form>
  );
}
