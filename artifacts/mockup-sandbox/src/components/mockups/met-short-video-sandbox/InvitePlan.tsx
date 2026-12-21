import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Clock3, MapPin, ShieldCheck, Users } from "lucide-react";
import "./_group.css";

type Step = "preview" | "invite" | "signin" | "detail" | "request";

export function InvitePlan() {
  const [step, setStep] = useState<Step>("preview");
  const [approvalRequired, setApprovalRequired] = useState(false);
  const [showApprovalInfo, setShowApprovalInfo] = useState(false);
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const dateLabel = date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const goBack = () => setStep(step === "invite" ? "preview" : step === "signin" ? "invite" : "preview");

  return (
    <main className="met-demo" style={{ width: 390, height: 844, overflow: "hidden", background: "var(--paper)", position: "relative" }}>
      <div style={{ height: 42, padding: "12px 22px 0", display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--forest)" }}><span>9:41</span><span style={{ letterSpacing: 2 }}>●●●  ▰</span></div>
      <header style={{ height: 49, padding: "0 20px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid var(--line)" }}>
        <button onClick={goBack} aria-label="Back" style={{ border: 0, padding: 5, background: "transparent", color: "var(--forest)" }}><ArrowLeft size={20} /></button>
        <span className="met-heading" style={{ fontSize: 14, fontWeight: 800 }}>{step === "detail" || step === "request" ? "Plan details" : "You’re invited"}</span>
        <span style={{ width: 27 }} />
      </header>

      {step === "detail" ? <div className="met-enter">
        <div style={{ height: 275, position: "relative" }}>
          <img src="/__mockup/images/sunroom-cafe-cover.jpg" alt="Friends sharing coffee at a sunlit neighborhood cafe" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <div style={{ position: "absolute", inset: "auto 0 0", padding: "45px 22px 18px", background: "linear-gradient(transparent,rgba(23,49,35,.82))", color: "#fff" }}>
            <div style={{ fontSize: 10, letterSpacing: 1.2, fontWeight: 700, textTransform: "uppercase" }}>A plan with your people</div>
            <div className="met-heading" style={{ fontSize: 31, fontWeight: 800, marginTop: 4 }}>Coffee at Sunroom</div>
          </div>
        </div>
        <section style={{ padding: "19px 22px" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 17 }}>
            <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#d8e8ce", display: "grid", placeItems: "center", color: "var(--forest)", fontWeight: 800 }}>M</div>
            <div><div style={{ fontSize: 12, fontWeight: 700 }}>Maya Chen invited you</div><div style={{ fontSize: 10, color: "var(--muted)", marginTop: 2 }}>A little time together, made easy</div></div>
          </div>
          <div style={{ display: "grid", gap: 12, borderBottom: "1px solid var(--line)", paddingBottom: 17 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}><Clock3 size={16} color="#3a9840" />{dateLabel} · 9:00 PM</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}><MapPin size={16} color="#3a9840" />Sunroom Cafe</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12 }}><Users size={16} color="#3a9840" />Maya, you, and a few friends</div>
          </div>
          <div style={{ marginTop: 16, background: "var(--green-wash)", borderRadius: 14, padding: 14 }}>
            <div style={{ color: "#2e7733", fontSize: 10, fontWeight: 800, letterSpacing: .8, textTransform: "uppercase" }}>Welcome note</div>
            <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 6, color: "var(--forest)" }}>“So glad you can make it. I’ll save us a spot by the window.”</div>
          </div>
          <div style={{ marginTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between", color: "var(--muted)", fontSize: 10 }}>
            <span>Response saved for this demo</span><span style={{ color: "#337f38", display: "flex", alignItems: "center", gap: 4 }}><Check size={13} /> Going</span>
          </div>
        </section>
      </div> : null}

      {step === "request" ? <section className="met-enter" style={{ padding: "35px 22px" }}>
        <div style={{ margin: "0 auto 16px", width: 52, height: 52, background: "#f0ead6", color: "#8b6b23", borderRadius: 18, display: "grid", placeItems: "center" }}><ShieldCheck size={24} /></div>
        <h1 className="met-heading" style={{ margin: "0 0 8px", textAlign: "center", fontSize: 24 }}>Request sent</h1>
        <p style={{ textAlign: "center", color: "var(--muted)", fontSize: 12, lineHeight: 1.6, margin: "0 auto 22px", maxWidth: 280 }}>Maya needs to approve your request. You’re not confirmed yet.</p>
        <div style={{ padding: 15, background: "#fffef8", border: "1px solid var(--line)", borderRadius: 15, display: "flex", alignItems: "center", gap: 11 }}>
          <img src="/__mockup/images/sunroom-cafe-cover.jpg" alt="" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 11 }} />
          <div><div className="met-heading" style={{ fontSize: 14, fontWeight: 800 }}>Coffee at Sunroom</div><div style={{ marginTop: 4, fontSize: 10, color: "var(--muted)" }}>Request pending · Host approval</div></div>
        </div>
        <button onClick={() => setStep("preview")} style={{ width: "100%", marginTop: 18, border: 0, borderRadius: 13, padding: 13, color: "#f8f6ed", background: "var(--forest)", fontSize: 12, fontWeight: 700 }}>Back to invitation</button>
      </section> : null}

      {step === "preview" || step === "invite" || step === "signin" ? <div className="met-enter">
        <section style={{ padding: "15px 20px 0" }}>
          <div style={{ fontSize: 10, color: "var(--muted)", letterSpacing: 1, textTransform: "uppercase", fontWeight: 800 }}>A plan from Maya</div>
          <h1 className="met-heading" style={{ margin: "5px 0 13px", fontSize: 27, lineHeight: 1.1, letterSpacing: "-.8px", color: "var(--forest)" }}>Coffee at<br />Sunroom Cafe</h1>
        </section>
        <div style={{ margin: "0 20px", height: 174, borderRadius: 18, overflow: "hidden", position: "relative" }}>
          <img src="/__mockup/images/sunroom-cafe-cover.jpg" alt="Friends catching up over coffee at Sunroom Cafe" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          <div style={{ position: "absolute", bottom: 10, left: 11, background: "rgba(25,50,35,.86)", borderRadius: 20, color: "#fff", padding: "6px 9px", fontSize: 10, display: "flex", gap: 5, alignItems: "center" }}><MapPin size={12} /> Sunroom Cafe</div>
        </div>
        <section style={{ padding: "15px 22px 0" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div style={{ width: 35, height: 35, borderRadius: "50%", background: "#d8e8ce", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 12 }}>M</div>
            <div style={{ flex: 1 }}><div style={{ fontSize: 12, fontWeight: 700 }}>Maya Chen</div><div style={{ color: "var(--muted)", fontSize: 10 }}>invited you to join</div></div>
            <span style={{ color: "#367b39", background: "var(--green-wash)", padding: "6px 9px", borderRadius: 18, fontWeight: 700, fontSize: 9 }}>FRIENDS</span>
          </div>
          <div style={{ display: "flex", gap: 11, marginTop: 15 }}>
            <div style={{ flex: 1, background: "#fffef8", border: "1px solid var(--line)", borderRadius: 13, padding: "11px 12px" }}><div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 9, color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}><Clock3 size={12} /> When</div><div style={{ marginTop: 6, fontSize: 11, fontWeight: 700 }}>Tomorrow, 9:00 PM</div></div>
            <div style={{ flex: 1, background: "#fffef8", border: "1px solid var(--line)", borderRadius: 13, padding: "11px 12px" }}><div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 9, color: "var(--muted)", fontWeight: 700, textTransform: "uppercase" }}><MapPin size={12} /> Where</div><div style={{ marginTop: 6, fontSize: 11, fontWeight: 700 }}>Sunroom Cafe</div></div>
          </div>
          <p style={{ color: "#627064", fontSize: 11, lineHeight: 1.5, margin: "13px 1px 0" }}>“Coffee and a catch-up? I’ll save us a spot by the window.”</p>
          <button onClick={() => setShowApprovalInfo(!showApprovalInfo)} style={{ border: 0, background: "transparent", color: "var(--muted)", padding: "8px 0 0", display: "flex", alignItems: "center", gap: 6, fontSize: 9, textAlign: "left" }}><ShieldCheck size={13} /> {approvalRequired ? "Host approval required" : "Open invite · no approval needed"} <ChevronRight size={12} /></button>
          {showApprovalInfo && <div style={{ marginTop: 5, padding: 9, borderRadius: 10, background: "#f0ead6", color: "#69582e", fontSize: 10, lineHeight: 1.4 }}>Some plans require host approval. In that case, signing in sends a request—it does not confirm your place.</div>}
        </section>
        {step === "preview" ? <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "var(--paper)", padding: "13px 21px 24px", borderTop: "1px solid var(--line)" }}>
          <button onClick={() => setStep("invite")} style={{ width: "100%", border: 0, borderRadius: 14, padding: 14, color: "#f8f6ed", background: "var(--forest)", fontSize: 12, fontWeight: 700 }}>Open invitation <ArrowRight size={14} style={{ verticalAlign: "middle", marginLeft: 6 }} /></button>
          <div style={{ display: "flex", justifyContent: "center", gap: 7, marginTop: 11, alignItems: "center", fontSize: 9, color: "var(--muted)" }}><img src="/__mockup/images/met-app-icon.png" alt="" style={{ width: 15, height: 15, borderRadius: 4 }} /> Shared with Met</div>
        </div> : null}
        {step === "invite" ? <div className="met-enter" style={{ position: "absolute", bottom: 0, left: 0, right: 0, background: "var(--paper)", padding: "12px 21px 24px", borderTop: "1px solid var(--line)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 10, color: "var(--muted)", marginBottom: 9 }}>
            <span>Demo setting: host approval</span>
            <button aria-pressed={approvalRequired} onClick={() => setApprovalRequired(!approvalRequired)} style={{ border: 0, borderRadius: 20, background: approvalRequired ? "var(--forest)" : "#d5d9cf", padding: 3, width: 42, height: 23 }}><span style={{ display: "block", width: 17, height: 17, borderRadius: 20, background: "#fff", transform: approvalRequired ? "translateX(19px)" : "translateX(0)", transition: "transform 180ms" }} /></button>
          </div>
          <button onClick={() => setStep("signin")} style={{ width: "100%", border: 0, borderRadius: 14, padding: 14, color: "var(--forest)", background: "var(--green)", fontSize: 12, fontWeight: 800 }}>Sign in to respond</button>
          <button onClick={() => setStep("preview")} style={{ width: "100%", border: 0, background: "transparent", color: "var(--muted)", padding: "9px 0 0", fontSize: 10 }}>Not now</button>
        </div> : null}
        {step === "signin" ? <div className="met-enter" style={{ position: "absolute", inset: "auto 0 0", background: "var(--paper)", borderTop: "1px solid var(--line)", padding: "15px 21px 24px" }}>
          <div style={{ textAlign: "center", fontSize: 14, fontWeight: 800 }} className="met-heading">Welcome to Met</div>
          <div style={{ textAlign: "center", color: "var(--muted)", fontSize: 10, margin: "4px 0 13px" }}>Sign in to respond to Maya’s invitation</div>
          <div style={{ border: "1px solid var(--line)", background: "#fffef8", borderRadius: 12, padding: 11, fontSize: 11, color: "var(--muted)", marginBottom: 9 }}>Email or phone number</div>
          <button onClick={() => setStep(approvalRequired ? "request" : "detail")} style={{ width: "100%", border: 0, borderRadius: 13, padding: 13, color: "#f8f6ed", background: "var(--forest)", fontSize: 12, fontWeight: 700 }}>{approvalRequired ? "Continue and request to join" : "Continue"}</button>
          <div style={{ textAlign: "center", color: "var(--muted)", fontSize: 9, marginTop: 8 }}>Sample sign-in · no account is created</div>
        </div> : null}
      </div> : null}
    </main>
  );
}
