import { useEffect, useState } from "react";
import { OAUTH_PROVIDERS } from "../config";
import { sendLink, signInWith, useAccount, verifyCode } from "../supa";
import { useNav } from "../nav";
import { Ed, Globe, Icon, TopBar } from "../ui";

const WHY: Record<string, string> = {
  streak: "Keep your streak and press passes on any phone.",
  friends: "Play against your friends, with a weekly leaderboard.",
  member: "Sign in first, so your membership follows you.",
  join: "Sign in to accept your friend's invite.",
};

export default function SignIn({ why }: { why?: string }) {
  const nav = useNav();
  const { session } = useAccount();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Signed in (here, or by tapping the link in another tab): close the sheet.
  useEffect(() => { if (session) nav.back(); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErr(""); setBusy(true);
    try { await sendLink(email); setSent(true); }
    catch (x) { setErr((x as Error).message.includes("rate") ? "Too many emails just now. Wait a few minutes and try again." : (x as Error).message); }
    finally { setBusy(false); }
  };
  const verify = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErr(""); setBusy(true);
    try { await verifyCode(email, code); }
    catch { setErr("That code didn't work. Check it, or use the link in the email."); }
    finally { setBusy(false); }
  };

  return (
    <div className="scroll">
      <TopBar close />
      <div className="pad signin">
        <div className="signin-art"><Globe size={130} /></div>
        <h1>{sent ? "Check your email" : "Keep your streak on any phone"}</h1>
        <p className="dek">{sent ? `We sent a sign-in link to ${email}. Open it on this phone and you're in.` : WHY[why || ""] || "Save your press passes, play with friends and pick the topics you want alerts for."}</p>
        {!sent ? (
          <form onSubmit={send} className="form">
            <label htmlFor="em">Email</label>
            <input id="em" type="email" inputMode="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(ev) => setEmail(ev.target.value)} />
            <button type="submit" className="btn primary big" disabled={busy}><Icon name="mail" size={18} /> {busy ? "Sending…" : "Email me a sign-in link"}</button>
            {OAUTH_PROVIDERS.includes("google") && <button type="button" className="btn big" onClick={() => signInWith("google").catch((x) => setErr(x.message))}>Continue with Google</button>}
            {OAUTH_PROVIDERS.includes("apple") && <button type="button" className="btn big dark" onClick={() => signInWith("apple").catch((x) => setErr(x.message))}>Continue with Apple</button>}
          </form>
        ) : (
          <form onSubmit={verify} className="form">
            <label htmlFor="code">Or type the code from the email, if it has one</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={8} placeholder="123456" value={code} onChange={(ev) => setCode(ev.target.value.replace(/\D/g, ""))} />
            <button type="submit" className="btn primary big" disabled={busy || code.length < 6}>{busy ? "Checking…" : "Sign in with the code"}</button>
            <button type="button" className="linkish" onClick={() => { setSent(false); setCode(""); }}>Use a different email</button>
          </form>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <button type="button" className="linkish center" onClick={nav.dismiss}>Not now, keep playing</button>
        <Ed size={36} label={false}><p className="line1">No password to remember. We never post for you, and your email stays with us.</p></Ed>
      </div>
    </div>
  );
}
