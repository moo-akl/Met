import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Clock3, Coffee, Edit3, MapPin, Star } from "lucide-react";
import { makeLocalActivityDraft } from "../../../../../met/lib/localActivityDraft";
import "./_group.css";

const sample = "Let’s have coffee at Sunroom Cafe tomorrow at 9 pm";
const normalizeDraftText = (text: string) => text.replace(/[’‘]/g, "'");
const initialDraft = makeLocalActivityDraft(normalizeDraftText(sample), new Date(), new Date());
const initialStart = initialDraft.startsAt ?? new Date();
const displayTitle = (value: string) => value ? value.charAt(0).toUpperCase() + value.slice(1) : value;

function formatDraftDate(date: Date) {
  const day = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const time = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    ...(date.getMinutes() ? { minute: "2-digit" } : {}),
  });
  return `${day} · ${time}`;
}

export function QuickDraft() {
  const [idea, setIdea] = useState(sample);
  const [applied, setApplied] = useState(false);
  const [title, setTitle] = useState(displayTitle(initialDraft.title));
  const [place, setPlace] = useState(initialDraft.placeCue ?? "");
  const [startsAt, setStartsAt] = useState(initialStart);
  const [showDetails, setShowDetails] = useState(true);
  const apply = () => {
    if (!idea.trim()) return;
    const draft = makeLocalActivityDraft(normalizeDraftText(idea), new Date(), new Date());
    setTitle(displayTitle(draft.title));
    setPlace(draft.placeCue ?? "");
    if (draft.startsAt) setStartsAt(draft.startsAt);
    setApplied(true);
    setShowDetails(true);
  };

  return (
    <main className="met-demo" style={{ width: 390, height: 844, overflow: "hidden", background: "var(--paper)", position: "relative" }}>
      <div style={{ height: 42, padding: "12px 22px 0", display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700, color: "var(--forest)" }}>
        <span>9:41</span><span style={{ letterSpacing: 2 }}>●●●  ▰</span>
      </div>
      <header style={{ padding: "8px 22px 15px", display: "flex", alignItems: "center", borderBottom: "1px solid var(--line)" }}>
        <button aria-label="Back" onClick={() => { setApplied(false); setIdea(sample); }} style={{ border: 0, background: "transparent", color: "var(--forest)", padding: 5 }}><ArrowLeft size={20} /></button>
        <div style={{ flex: 1, textAlign: "center", fontSize: 15, fontWeight: 800, letterSpacing: "-.2px" }}>Create a plan</div>
        <button aria-label="More options" onClick={() => setShowDetails(!showDetails)} style={{ border: 0, background: "transparent", color: "var(--forest)", padding: 5 }}><ChevronDown size={19} /></button>
      </header>
      <section style={{ padding: "20px 21px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}>
          <div style={{ background: "var(--green-wash)", borderRadius: 9, padding: 7, color: "#277c2b" }}><Edit3 size={15} /></div>
          <div>
            <div className="met-heading" style={{ fontSize: 14, fontWeight: 800 }}>Start with your idea</div>
            <div style={{ color: "var(--muted)", fontSize: 10 }}>A simple starting draft made from your own words.</div>
          </div>
        </div>
        <div style={{ fontSize: 11, color: "var(--muted)", margin: "12px 0 7px" }}>What are you thinking?</div>
        <textarea aria-label="Plan idea" value={idea} onChange={(e) => { setIdea(e.target.value); setApplied(false); }} maxLength={240} style={{ width: "100%", height: 91, resize: "none", background: "#fffef8", color: "var(--ink)", border: "1px solid var(--line)", borderRadius: 14, padding: "12px 13px", fontSize: 13, lineHeight: 1.5, outlineColor: "var(--green)" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 9 }}>
          <span style={{ color: "var(--muted)", fontSize: 10 }}>A local draft from your words</span>
          <button onClick={apply} style={{ border: 0, borderRadius: 20, color: "var(--forest)", background: "var(--green)", padding: "9px 13px", fontWeight: 800, fontSize: 11, display: "flex", gap: 6, alignItems: "center" }}><Star size={13} /> Make a draft</button>
        </div>
      </section>

      {applied ? <section className="met-enter" style={{ margin: "17px 21px 0", padding: 13, background: "var(--green-wash)", border: "1px solid #cbe9c8", borderRadius: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, color: "#286b2a", fontSize: 11, fontWeight: 700 }}><Check size={14} /> Your draft is ready. Review and edit it before sharing.</div>
      </section> : null}

      <section style={{ margin: "19px 21px 0", background: "#fffef8", border: "1px solid var(--line)", borderRadius: 19, padding: 16, boxShadow: "0 5px 16px rgba(35,55,40,.045)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 17 }}>
          <div style={{ color: "var(--muted)", fontSize: 10, fontWeight: 800, letterSpacing: 1 }}>PLAN PREVIEW</div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid var(--line)", borderRadius: 30, padding: "5px 8px", fontSize: 10, fontWeight: 700 }}><Coffee size={12} color="#35833a" /> Coffee</span>
        </div>
        <label style={{ fontSize: 10, color: "var(--muted)" }}>Plan title</label>
        <input aria-label="Plan title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ display: "block", width: "100%", border: 0, borderBottom: "1px solid var(--line)", padding: "3px 0 9px", marginBottom: 13, color: "var(--forest)", fontSize: 25, fontWeight: 800, letterSpacing: "-.8px", background: "transparent", outline: "none" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 12, marginBottom: 10 }}><Clock3 size={15} color="#3a9840" /><span>{formatDraftDate(startsAt)}</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 12 }}>
          <MapPin size={15} color="#3a9840" />
          <input aria-label="Location search cue" value={place} onChange={(e) => setPlace(e.target.value)} style={{ minWidth: 0, flex: 1, border: 0, color: "var(--ink)", background: "transparent", outline: "none", padding: "3px 0" }} />
        </div>
        {showDetails && <div style={{ borderTop: "1px solid var(--line)", paddingTop: 13, marginTop: 14, display: "flex", gap: 9, alignItems: "flex-start" }}>
          <div style={{ flex: 1, borderRadius: 11, background: "#f3f2e9", padding: 10, color: "#667466", fontSize: 10, lineHeight: 1.5 }}>
            Location search filled with “{place || "Add a location"}”. Choose a result to confirm it.
          </div>
        </div>}
        <div style={{ display: "flex", gap: 7, marginTop: 16 }}>
          <button onClick={() => setShowDetails(!showDetails)} style={{ flex: 1, border: "1px solid var(--line)", background: "transparent", color: "var(--forest)", borderRadius: 12, padding: "11px 8px", fontSize: 11, fontWeight: 700, display: "flex", gap: 6, justifyContent: "center", alignItems: "center" }}><Edit3 size={13} /> {showDetails ? "Hide notes" : "Edit details"}</button>
          <button onClick={() => setApplied(true)} style={{ flex: 1.2, border: 0, background: "var(--forest)", color: "#f8f6ed", borderRadius: 12, padding: "11px 8px", fontSize: 11, fontWeight: 700, display: "flex", gap: 6, justifyContent: "center", alignItems: "center" }}>Looks good <ArrowRight size={13} /></button>
        </div>
      </section>
      <footer style={{ position: "absolute", bottom: 0, width: "100%", padding: "12px 20px 22px", borderTop: "1px solid var(--line)", background: "var(--paper)", display: "flex", justifyContent: "center", color: "var(--muted)", fontSize: 10 }}>
        <img src="/__mockup/images/met-app-icon.png" alt="" style={{ width: 17, height: 17, borderRadius: 5, marginRight: 7, objectFit: "cover" }} /> Met · Make the moment a plan
      </footer>
    </main>
  );
}
