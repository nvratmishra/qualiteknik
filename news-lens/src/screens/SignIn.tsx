import { useEffect, useRef, useState } from "react";
import { OAUTH_PROVIDERS } from "../config";
import { sendLink, signInWith, useAccount, verifyCode, verifyLink } from "../supa";
import { useNav } from "../nav";
import { Ed, Globe, Icon, TopBar } from "../ui";

const WHY: Record<string, string> = {
  signup: "A free account keeps your streak, press passes and follows on any phone or computer.",
  streak: "Keep your streak and press passes on any phone.",
  friends: "Play against your friends, with a weekly leaderboard.",
  member: "Sign in first, so your membership follows you.",
  join: "Sign in to accept your friend's invite.",
};
const PROBLEM: Record<string, string> = {
  link: "That sign-in link opened outside the app, so it couldn't finish here. Ask for a new email below and type the code from it.",
  expired: "That sign-in link has expired or was already used. Ask for a new email below and type the code from it.",
};
const LAST_EMAIL = "newslens-app-signin-email";

/** Sign in with an emailed code (works in any app or browser), or the link in the same email. */
export default function SignIn({ why }: { why?: string }) {
  const nav = useNav();
  const { session } = useAccount();
  const [email, setEmail] = useState(() => { try { return localStorage.getItem(LAST_EMAIL) || ""; } catch { return ""; } });
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  // Signed in (here, or by the link in another tab): close the sheet.
  useEffect(() => { if (session) nav.back(); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    setErr(""); setBusy(true);
    try {
      await sendLink(email);
      try { localStorage.setItem(LAST_EMAIL, email.trim()); } catch { /* fine */ }
      setSent(true); setCode(""); setWait(60);
      window.setTimeout(() => codeRef.current?.focus(), 350);
    } catch (x) {
      const m = (x as Error).message;
      setErr(/rate|seconds|security purposes/i.test(m) ? "Too many emails just now. Wait a minute and try again." : m);
    } finally { setBusy(false); }
  };
  const verify = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErr(""); setBusy(true);
    try { await verifyCode(email, code); }
    catch { setErr("That code didn't work. Check the newest email, or ask for a new one."); }
    finally { setBusy(false); }
  };

  return (
    <div className="scroll">
      <TopBar close />
      <div className="pad signin">
        <div className="signin-art"><Globe size={120} /></div>
        <h1>{sent ? "Type the code from the email" : "Sign up or sign in"}</h1>
        {!sent && why && PROBLEM[why] && <p className="err" role="alert">{PROBLEM[why]}</p>}
        <p className="dek">{sent
          ? `We sent a code to ${email.trim()}. It can take a minute to arrive; check spam if it doesn't.`
          : WHY[why || ""] || "Save your press passes, play with friends and pick the places you want alerts for."}</p>

        {!sent ? (
          <form onSubmit={send} className="form">
            <label htmlFor="em">Email</label>
            <input id="em" type="email" inputMode="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(ev) => setEmail(ev.target.value)} />
            <button type="submit" className="btn primary big" disabled={busy}><Icon name="mail" size={18} /> {busy ? "Sending…" : "Email me a code"}</button>
            <p className="fine">New here? This one email sets up your account. Signed up before? It signs you in. No password either way.</p>
            {OAUTH_PROVIDERS.includes("google") && <button type="button" className="btn big" onClick={() => signInWith("google").catch((x) => setErr(x.message))}>Continue with Google</button>}
            {OAUTH_PROVIDERS.includes("apple") && <button type="button" className="btn big dark" onClick={() => signInWith("apple").catch((x) => setErr(x.message))}>Continue with Apple</button>}
          </form>
        ) : (
          <form onSubmit={verify} className="form">
            <label htmlFor="code">Code</label>
            <input id="code" ref={codeRef} className="codebox" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={10}
              placeholder="123456" value={code} onChange={(ev) => setCode(ev.target.value.replace(/\D/g, ""))} />
            <button type="submit" className="btn primary big" disabled={busy || code.length < 6}>{busy ? "Checking…" : "Sign in"}</button>
            <p className="fine">Or open the email on this device and tap its link.</p>
            <div className="row2">
              <button type="button" className="btn small" disabled={busy || wait > 0} onClick={() => void send()}>{wait > 0 ? `Send again (${wait})` : "Send again"}</button>
              <button type="button" className="btn small" onClick={() => { setSent(false); setCode(""); setErr(""); }}>Other email</button>
            </div>
          </form>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="linkish center" onClick={nav.dismiss}>Not now, keep playing</button>
        <Ed size={36} label={false}><p className="line1">No password to remember. We never post for you, and your email stays with us.</p></Ed>
      </div>
    </div>
  );
}

/** Opened from the link in a sign-in email (#/verify/<token>). */
export function Verify({ token }: { token: string }) {
  const nav = useNav();
  const { session } = useAccount();
  const [state, setState] = useState<"ready" | "busy" | "done" | "failed">(session ? "done" : "ready");
  const [err, setErr] = useState("");
  useEffect(() => { if (session && state !== "done") setState("done"); }, [session, state]);

  const finish = async () => {
    setState("busy"); setErr("");
    try { await verifyLink(token); setState("done"); }
    catch (x) {
      const m = (x as Error).message || "";
      setErr(/expired|invalid|not found/i.test(m) ? "This link has expired or was already used." : m);
      setState("failed");
    }
  };

  return (
    <div className="scroll">
      <TopBar close />
      <div className="pad signin">
        <div className="signin-art"><Globe size={120} /></div>
        <h1>{state === "done" ? "You're signed in" : state === "failed" ? "That link didn't work" : "One tap to finish signing in"}</h1>
        {state === "done" ? (
          <>
            <Ed mood="ok"><p className="line1">Welcome to the desk. Your streak and press passes now follow you to any phone.</p></Ed>
            <button type="button" className="btn primary big" onClick={nav.dismiss}>Start reading</button>
          </>
        ) : state === "failed" ? (
          <>
            <p className="err" role="alert">{err} Ask for a new email and type the code from it.</p>
            <button type="button" className="btn primary big" onClick={() => nav.replace({ name: "signin" })}>Get a new code</button>
          </>
        ) : (
          <>
            <p className="dek">This confirms it's you and signs you in on this phone.</p>
            <button type="button" className="btn primary big" disabled={state === "busy"} onClick={finish}>{state === "busy" ? "Signing you in…" : "Finish signing in"}</button>
          </>
        )}
      </div>
    </div>
  );
}
