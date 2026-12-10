import { useState } from "react";
import "./_group.css";

type ActivityType = "plan" | "hangout" | "venue";

const typeCopy: Record<ActivityType, { title: string; eyebrow: string; audience: string; action: string }> = {
  plan: {
    title: "Plan",
    eyebrow: "JUST YOUR PEOPLE",
    audience: "Invite-only · only invited friends can see this plan.",
    action: "Create private plan",
  },
  hangout: {
    title: "Hangout",
    eyebrow: "OPEN INVITATION",
    audience: "Public · people can request to join. You approve each request.",
    action: "Post hangout",
  },
  venue: {
    title: "Venue Event",
    eyebrow: "HOSTED BY A PLACE",
    audience: "For venue hosts · guests can find your event and RSVP.",
    action: "Create venue event",
  },
};

function makeLocalDraft(idea: string, kind: ActivityType) {
  const cleanIdea = idea.replace(/\s+/g, " ").trim();
  const titleSeed = cleanIdea
    .replace(/^(?:let'?s|we could|we should|i want to|maybe)\s+/i, "")
    .replace(/\b(?:today|tonight|tomorrow|this weekend|next week|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/gi, "")
    .replace(/\b(?:at|near|in)\s+.+$/i, "")
    .replace(/[,.!?;]+$/g, "")
    .trim();
  const titleIdeas = [
    { test: /\b(?:coffee|cafe|café)\b/i, title: "Coffee and a catch-up" },
    { test: /\bbrunch\b/i, title: "A little brunch together" },
    { test: /\b(?:dinner|restaurant|tacos|pizza)\b/i, title: "Dinner together" },
    { test: /\b(?:walk|garden|park|hike|trail)\b/i, title: "A little time outdoors" },
    { test: /\b(?:music|concert|jazz|show)\b/i, title: "An evening with music" },
  ];
  const title = titleIdeas.find((candidate) => candidate.test.test(cleanIdea))?.title
    || titleSeed.slice(0, 58)
    || (kind === "venue" ? "A gathering at our venue" : "Time together");
  const dateCue = cleanIdea.match(/\b(?:today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i)?.[0];
  const placeMatch = cleanIdea.match(/\b(?:at|near|in)\s+([^,.;]+?)(?=\s+(?:then|after|before|with|today|tonight|tomorrow|this weekend|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|[,.;]|$)/i);
  const placeCue = placeMatch?.[1]?.trim();
  const hints = [
    dateCue ? `I noticed “${dateCue}” — choose the exact date and time below.` : "",
    placeCue ? `“${placeCue}” may be a place — confirm it with location search.` : "",
  ].filter(Boolean);

  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    description: cleanIdea,
    hints,
  };
}

function Icon({ name, size = 17 }: { name: string; size?: number }) {
  const shared = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };
  if (name === "pin") return <svg {...shared}><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  if (name === "clock") return <svg {...shared}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
  if (name === "lock") return <svg {...shared}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></svg>;
  if (name === "people") return <svg {...shared}><circle cx="9" cy="8" r="3" /><path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v1" /></svg>;
  if (name === "spark") return <svg {...shared}><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" /></svg>;
  if (name === "arrow") return <svg {...shared}><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
  if (name === "image") return <svg {...shared}><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>;
  if (name === "plus") return <svg {...shared}><path d="M12 5v14M5 12h14" /></svg>;
  if (name === "check") return <svg {...shared}><path d="m5 12 4 4L19 6" /></svg>;
  return null;
}

export function LiveCanvas() {
  const [kind, setKind] = useState<ActivityType>("plan");
  const [title, setTitle] = useState("Sunday at the gardens");
  const [place, setPlace] = useState("The Butchart Gardens");
  const [description, setDescription] = useState("A slow wander through the spring blooms, then coffee nearby.");
  const [time, setTime] = useState("Tomorrow · 7:00 PM");
  const [showTimeChoices, setShowTimeChoices] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [inviteChoice, setInviteChoice] = useState<"friends" | "link">("friends");
  const [showFriends, setShowFriends] = useState(false);
  const [photoAdded, setPhotoAdded] = useState(false);
  const [capacity, setCapacity] = useState("24");
  const [visibility, setVisibility] = useState<"public" | "invite">("public");
  const [feedback, setFeedback] = useState("");
  const [idea, setIdea] = useState("A slow garden walk, then coffee nearby.");
  const [helperStatus, setHelperStatus] = useState("");
  const [helperHints, setHelperHints] = useState<string[]>([]);

  const copy = typeCopy[kind];
  const onSubmit = () => {
    setFeedback(kind === "plan" && inviteChoice === "friends" && !showFriends
      ? "Choose your people to finish this private plan."
      : kind === "hangout"
        ? "Your hangout preview is ready to post."
        : kind === "venue"
          ? "Your venue event is ready for guests."
          : "Your private invitation is ready to send.");
  };
  const chooseType = (next: ActivityType) => {
    setKind(next);
    setFeedback("");
    setHelperStatus("");
  };
  const createLocalDraft = () => {
    if (!idea.trim()) {
      setHelperStatus("Add a few words about your idea first.");
      return;
    }
    const draft = makeLocalDraft(idea, kind);
    setTitle(draft.title);
    setDescription(draft.description);
    setHelperHints(draft.hints);
    setHelperStatus("Draft filled from your words. Review the details before sharing.");
    setShowOptional(true);
    setFeedback("");
  };

  return (
    <main className="live-canvas">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
        .live-canvas{--ink:#183c31;--forest:#174c3b;--leaf:#a4cf79;--lime:#d8edb9;--paper:#f4f3e9;--card:#fffef9;--muted:#71867a;--line:#dfe6d8;min-height:100dvh;background:radial-gradient(ellipse at 50% -12%,#e0edce 0,transparent 43%),var(--paper);color:var(--ink);font-family:'DM Sans',sans-serif;padding:0 0 34px;box-sizing:border-box;-webkit-font-smoothing:antialiased}
        .live-canvas *{box-sizing:border-box}.lc-shell{width:min(100%,430px);margin:0 auto;min-height:100dvh;position:relative;padding-bottom:98px}
        .lc-top{height:58px;padding:0 22px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(23,76,59,.09)}
        .lc-back{border:0;background:transparent;color:var(--ink);padding:8px 0;display:flex;align-items:center;gap:8px;font:600 13px 'DM Sans',sans-serif}
        .lc-wordmark{font:800 15px 'Manrope',sans-serif;letter-spacing:-.7px}.lc-wordmark span{color:#679958}
        .lc-save{border:0;background:transparent;color:var(--muted);font:600 12px 'DM Sans',sans-serif}
        .lc-main{padding:22px 20px 16px}
        .lc-kicker{font-size:10px;letter-spacing:1.8px;text-transform:uppercase;color:#718c72;font-weight:700;margin-bottom:9px}
        .lc-heading{font:800 27px/1.12 'Manrope',sans-serif;letter-spacing:-1.2px;margin:0 0 6px}
        .lc-sub{font-size:12px;color:var(--muted);margin:0 0 19px;line-height:1.5}
         .lc-local-helper{padding:12px;border:1px solid #dbe6d4;border-radius:16px;background:linear-gradient(145deg,rgba(255,254,249,.96),rgba(232,241,220,.8));margin:-3px 0 13px;box-shadow:0 7px 20px rgba(30,64,46,.045)}
         .lc-helper-head{display:flex;align-items:center;gap:8px;margin-bottom:9px}
         .lc-helper-mark{width:28px;height:28px;flex:0 0 auto;border-radius:10px;background:#e7f0dc;color:#527c4b;display:grid;place-items:center}
         .lc-helper-copy{min-width:0;flex:1}.lc-helper-copy strong{display:block;font:700 11px 'Manrope',sans-serif;color:var(--ink)}
         .lc-helper-copy span{display:block;margin-top:2px;color:var(--muted);font-size:9px}
         .lc-local-badge{flex:0 0 auto;padding:5px 7px;border:1px solid #d5e3ca;border-radius:99px;color:#57764f;font-size:8px;font-weight:800;letter-spacing:.7px;background:rgba(255,255,249,.6)}
         .lc-idea-input{width:100%;min-height:54px;resize:vertical;border:1px solid #dce6d6;border-radius:11px;background:#fffef9;padding:9px 10px;color:var(--ink);font:11px/1.45 'DM Sans',sans-serif;outline-color:#8db57b}
         .lc-helper-actions{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px}
         .lc-helper-privacy{color:#829183;font-size:9px;line-height:1.3}
         .lc-helper-button{min-height:31px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 11px;border:0;border-radius:99px;background:#e0edcf;color:#365c3b;font:700 10px 'DM Sans',sans-serif;cursor:pointer;white-space:nowrap;transition:transform .18s ease,background .18s ease}
         .lc-helper-button:hover{transform:translateY(-1px);background:#d2e5b9}
         .lc-helper-status{margin:8px 0 0;color:#456b4d;font-size:9px;line-height:1.4}
         .lc-helper-hints{margin-top:7px;padding:7px 9px;border-left:2px solid #9ab67d;border-radius:0 8px 8px 0;background:rgba(228,238,215,.7)}
         .lc-helper-hints p{margin:2px 0;color:#607762;font-size:9px;line-height:1.4}
         .lc-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
        .lc-type-row{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:17px}
        .lc-type{border:1px solid var(--line);background:rgba(255,254,249,.76);border-radius:13px;padding:10px 5px 9px;text-align:center;color:#728378;cursor:pointer;transition:transform .18s ease,background .18s ease,border-color .18s ease}
        .lc-type:hover{transform:translateY(-2px)}.lc-type strong{display:block;font-size:12px;color:inherit;line-height:1.2}.lc-type small{display:block;font-size:9px;margin-top:4px;color:#8b9a8d;line-height:1.2}
        .lc-type.active{background:var(--forest);border-color:var(--forest);color:#f6f5e9;box-shadow:0 7px 18px rgba(23,76,59,.13)}
        .lc-type.active small{color:#c2d8b5}
        .lc-stage{border:1px solid #dce5d6;border-radius:22px;background:rgba(255,254,249,.77);padding:15px;margin-bottom:13px;box-shadow:0 7px 24px rgba(30,64,46,.035)}
        .lc-stage-label{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
        .lc-stage-label strong{font:700 11px 'Manrope',sans-serif;letter-spacing:.8px;text-transform:uppercase;color:#779080}
        .lc-stage-label span{font-size:10px;color:#90a094}
        .lc-card{position:relative;overflow:hidden;border-radius:17px;padding:19px 17px 15px;background:linear-gradient(145deg,#e6efcf 0%,#d4e7bc 46%,#c4dca9 100%);min-height:207px;isolation:isolate;box-shadow:0 10px 26px rgba(33,76,44,.12);transition:transform .22s ease}
        .lc-card:before{content:"";position:absolute;z-index:-1;right:-48px;top:-73px;width:206px;height:206px;border-radius:50%;background:rgba(255,255,238,.33);box-shadow:0 0 0 22px rgba(255,255,238,.13),0 0 0 48px rgba(255,255,238,.1)}
        .lc-card:after{content:"";position:absolute;z-index:-1;right:15px;bottom:-53px;width:170px;height:105px;border:1px solid rgba(48,98,54,.14);border-radius:50%;transform:rotate(-20deg);box-shadow:0 -13px 0 -12px rgba(48,98,54,.2),0 -27px 0 -26px rgba(48,98,54,.18),0 -42px 0 -41px rgba(48,98,54,.15)}
        .lc-card-top{display:flex;align-items:center;justify-content:space-between;font-size:9px;font-weight:700;letter-spacing:1.3px;color:#46684a}
        .lc-private{display:flex;align-items:center;gap:5px;padding:5px 8px;border:1px solid rgba(50,91,55,.18);border-radius:99px;background:rgba(255,255,248,.38);font-size:9px;letter-spacing:.1px}
        .lc-card h2{font:800 23px/1.11 'Manrope',sans-serif;letter-spacing:-.8px;margin:20px 0 10px;max-width:270px;color:#1c4938}
        .lc-card-line{display:flex;align-items:center;gap:7px;font-size:11px;font-weight:600;color:#43634a;margin-top:7px}
        .lc-card-desc{font-size:11px;line-height:1.45;color:#587354;margin:11px 0 0;max-width:270px}
        .lc-card-stamp{position:absolute;right:15px;bottom:15px;width:42px;height:42px;border:1px solid rgba(47,94,54,.25);border-radius:50%;display:grid;place-items:center;color:#4f7951;background:rgba(255,255,240,.25);transform:rotate(-11deg)}
        .lc-edit-title{display:block;width:100%;border:0;background:transparent;padding:0;color:inherit;font:inherit;letter-spacing:inherit;outline:none}
        .lc-edit-title:focus{border-bottom:1px solid rgba(24,60,49,.4)}
        .lc-trust{display:flex;align-items:flex-start;gap:9px;padding:11px 12px;border-radius:14px;background:#f2f5e9;color:#66806c;font-size:11px;line-height:1.4;margin-top:11px}
        .lc-trust svg{flex:0 0 auto;color:#608353}
        .lc-essentials{display:flex;flex-direction:column;gap:9px}
        .lc-row{min-height:45px;padding:0 12px;display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:13px;background:var(--card);color:var(--ink)}
        .lc-row > svg{color:#729070;flex:0 0 auto}.lc-row input{min-width:0;flex:1;border:0;outline:0;background:transparent;color:var(--ink);font:600 12px 'DM Sans',sans-serif}
        .lc-row button{border:0;background:transparent;color:#71877a;font:600 11px 'DM Sans',sans-serif;white-space:nowrap}
        .lc-choice-pop{display:flex;gap:7px;flex-wrap:wrap;padding:2px 2px 0}
        .lc-chip{border:1px solid var(--line);border-radius:99px;background:#fffef9;padding:7px 10px;color:#718479;font:600 10px 'DM Sans',sans-serif;cursor:pointer}
        .lc-chip.selected{border-color:#6c9564;background:#e7f0db;color:#2c583e}
        .lc-invite{display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px solid #e8ece1;padding-top:12px;margin-top:2px}
        .lc-invite-copy{min-width:0}.lc-invite-copy strong{font-size:11px;display:block}.lc-invite-copy span{font-size:10px;color:var(--muted);display:block;margin-top:3px}
        .lc-small-action{border:0;border-radius:99px;background:#edf3e5;color:#426c4b;padding:8px 10px;font:700 10px 'DM Sans',sans-serif;white-space:nowrap;cursor:pointer}
        .lc-friends{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
        .lc-friend{border:1px solid #dce7d7;border-radius:99px;background:#fafbf4;color:#4b6854;font:600 10px 'DM Sans',sans-serif;padding:6px 9px;cursor:pointer}
        .lc-friend.selected{background:var(--forest);border-color:var(--forest);color:#f5f2e6}
        .lc-secondary{border:1px dashed #cbd9c7;border-radius:14px;background:transparent;width:100%;padding:11px 12px;color:#61806c;text-align:left;display:flex;align-items:center;justify-content:space-between;cursor:pointer;font:600 11px 'DM Sans',sans-serif}
        .lc-secondary span{display:flex;align-items:center;gap:8px}.lc-secondary em{font-size:10px;font-style:normal;color:#92a093;font-weight:500}
        .lc-optional{border:1px solid #e1e8dc;background:#f8f8f0;border-radius:14px;padding:12px;margin-top:9px;animation:lc-rise .22s ease both}
        .lc-optional label{display:block;font-size:10px;font-weight:700;color:#74877a;margin:8px 0 5px}
        .lc-optional textarea,.lc-optional input{width:100%;border:1px solid #dfe6d8;border-radius:10px;background:#fffef9;padding:9px 10px;color:var(--ink);font:11px/1.45 'DM Sans',sans-serif;outline-color:#8db57b}
        .lc-optional textarea{min-height:58px;resize:vertical}
        .lc-photo-add{border:1px dashed #cbd8c5;background:#fffef9;border-radius:10px;padding:10px;color:#68816d;font:600 10px 'DM Sans',sans-serif;display:flex;align-items:center;gap:7px;cursor:pointer}
        .lc-photo{height:72px;border-radius:10px;background:linear-gradient(135deg,#a3c18a,#688c6a);display:flex;align-items:flex-end;padding:8px;color:white;font-size:9px;letter-spacing:.6px}
        .lc-sticky{position:fixed;z-index:4;bottom:0;left:50%;transform:translateX(-50%);width:min(100%,430px);padding:12px 20px max(16px,env(safe-area-inset-bottom));background:linear-gradient(0deg,var(--paper) 78%,rgba(244,243,233,.88));}
        .lc-submit{width:100%;height:48px;border:0;border-radius:15px 15px 15px 4px;background:#78a85e;color:#173c2d;display:flex;align-items:center;justify-content:center;gap:9px;font:800 13px 'Manrope',sans-serif;cursor:pointer;box-shadow:0 7px 16px rgba(68,111,63,.16);transition:transform .18s ease,background .18s ease}
        .lc-submit:hover{transform:translateY(-2px);background:#8cba6d}.lc-feedback{margin:0 0 8px;padding:9px 11px;border-radius:11px;background:#e5eed8;color:#365b3f;font-size:11px;line-height:1.4}
        @keyframes lc-rise{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
        @media(min-width:600px){.live-canvas{padding:22px 0}.lc-shell{min-height:calc(100dvh - 44px);border:1px solid #dfe7d9;border-radius:28px;overflow:hidden;box-shadow:0 20px 60px rgba(36,70,48,.12);background:var(--paper)}.lc-sticky{position:absolute}.lc-top{background:rgba(244,243,233,.76)}}
        @media(prefers-reduced-motion:reduce){.live-canvas *, .live-canvas *:before,.live-canvas *:after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
      `}</style>
      <div className="lc-shell">
        <header className="lc-top">
          <button className="lc-back" onClick={() => setFeedback("Your draft stays right here.")} aria-label="Back"><span aria-hidden>‹</span> Back</button>
          <div className="lc-wordmark">m<span>e</span>t</div>
          <button className="lc-save" onClick={() => setFeedback("Draft saved on this device.")}>Save draft</button>
        </header>
        <section className="lc-main">
          <div className="lc-kicker">MAKE A MOMENT</div>
          <h1 className="lc-heading">Put it out there.</h1>
          <p className="lc-sub">Start with the feeling. Your invite takes shape as you do.</p>
          <div className="lc-type-row" role="tablist" aria-label="Choose gathering type">
            {(["plan", "hangout", "venue"] as ActivityType[]).map((item) => (
              <button key={item} role="tab" aria-selected={kind === item} className={`lc-type ${kind === item ? "active" : ""}`} onClick={() => chooseType(item)}>
                <strong>{typeCopy[item].title}</strong>
                <small>{item === "plan" ? "Invite friends" : item === "hangout" ? "Open to Met" : "Venue hosts"}</small>
              </button>
            ))}
          </div>
          <section className="lc-local-helper" aria-label="On-device draft helper">
            <div className="lc-helper-head">
              <span className="lc-helper-mark"><Icon name="spark" size={15} /></span>
              <div className="lc-helper-copy">
                <strong>Start with your idea</strong>
                <span>Get a simple draft, then make it yours.</span>
              </div>
              <span className="lc-local-badge">ON DEVICE</span>
            </div>
            <label className="lc-sr-only" htmlFor="lc-idea">Describe the gathering in a few words</label>
            <textarea
              id="lc-idea"
              className="lc-idea-input"
              maxLength={240}
              rows={2}
              value={idea}
              onChange={(event) => setIdea(event.target.value)}
              placeholder="e.g. Coffee and a walk by the water"
            />
            <div className="lc-helper-actions">
              <span className="lc-helper-privacy">Your words stay on this device.</span>
              <button className="lc-helper-button" onClick={createLocalDraft}>
                <Icon name="spark" size={13} /> Make a draft
              </button>
            </div>
            {helperStatus && <p className="lc-helper-status" role="status">{helperStatus}</p>}
            {helperHints.length > 0 && <div className="lc-helper-hints">
              {helperHints.map((hint) => <p key={hint}>{hint}</p>)}
            </div>}
          </section>
          <section className="lc-stage">
            <div className="lc-stage-label"><strong>Your living invite</strong><span>Updates as you go</span></div>
            <article className="lc-card" aria-label="Live invitation preview">
              <div className="lc-card-top"><span>{copy.eyebrow}</span><span className="lc-private"><Icon name={kind === "plan" ? "lock" : kind === "hangout" ? "people" : "spark"} size={12} />{kind === "plan" ? "PRIVATE" : kind === "hangout" ? "REQUEST TO JOIN" : "VENUE HOST"}</span></div>
              <h2><input className="lc-edit-title" aria-label="Gathering name" maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} /></h2>
              <div className="lc-card-line"><Icon name="clock" size={14} />{time}</div>
              <div className="lc-card-line"><Icon name="pin" size={14} />{place || "Choose a place"}</div>
              {description && <p className="lc-card-desc">{description}</p>}
              <div className="lc-card-stamp"><Icon name="spark" size={19} /></div>
            </article>
            <div className="lc-trust"><Icon name={kind === "plan" ? "lock" : "people"} size={15} /><span>{copy.audience}</span></div>
          </section>

          <section className="lc-stage">
            <div className="lc-stage-label"><strong>The essentials</strong><span>Just the details</span></div>
            <div className="lc-essentials">
              <div className="lc-row"><Icon name="clock" /><input aria-label="Start time" value={time} readOnly /><button onClick={() => setShowTimeChoices((v) => !v)} aria-expanded={showTimeChoices}>Change</button></div>
              {showTimeChoices && <div className="lc-choice-pop">{["Tomorrow · 7:00 PM", "Tomorrow · 5:30 PM", "Saturday · 10:00 AM"].map((option) => <button key={option} className={`lc-chip ${time === option ? "selected" : ""}`} onClick={() => { setTime(option); setShowTimeChoices(false); }}>{option}</button>)}</div>}
              <div className="lc-row"><Icon name="pin" /><input aria-label="Place" value={place} onChange={(event) => setPlace(event.target.value)} /><button onClick={() => setPlace(place ? "" : "The Butchart Gardens")}>{place ? "Edit" : "Use sample"}</button></div>
              <div className="lc-invite">
                <div className="lc-invite-copy"><strong>{kind === "plan" ? "Who gets the invitation?" : kind === "hangout" ? "Who can join?" : "Guest access"}</strong><span>{kind === "plan" ? (inviteChoice === "friends" ? "Pick friends or make a private link." : "Anyone with your link can be invited.") : kind === "hangout" ? "Public listing · approval stays with you." : visibility === "public" ? "Guests can discover and RSVP." : "Share with an invitation link."}</span></div>
                {kind === "plan" ? <button className="lc-small-action" onClick={() => setShowFriends((v) => !v)}>{showFriends ? "Done" : "Choose friends"}</button> : null}
                {kind === "venue" ? <button className="lc-small-action" onClick={() => setVisibility((v) => v === "public" ? "invite" : "public")}>{visibility === "public" ? "Public" : "Invite only"}</button> : null}
              </div>
              {kind === "plan" && <div className="lc-choice-pop">
                <button className={`lc-chip ${inviteChoice === "friends" ? "selected" : ""}`} onClick={() => setInviteChoice("friends")}>Selected friends</button>
                <button className={`lc-chip ${inviteChoice === "link" ? "selected" : ""}`} onClick={() => { setInviteChoice("link"); setShowFriends(false); }}>Private invite link</button>
              </div>}
              {kind === "plan" && showFriends && <div className="lc-friends">{["Maya", "Noah", "Sofia"].map((friend, i) => <button key={friend} className={`lc-friend ${i === 0 ? "selected" : ""}`} onClick={(event) => event.currentTarget.classList.toggle("selected")}>{friend}</button>)}</div>}
              {kind === "venue" && <div className="lc-row" style={{ marginTop: 9 }}><Icon name="people" /><span style={{ flex: 1, fontSize: 11, fontWeight: 600 }}>Guest capacity</span><input aria-label="Guest capacity" style={{ flex: "0 0 48px", textAlign: "right" }} value={capacity} onChange={(event) => setCapacity(event.target.value.replace(/\D/g, ""))} /></div>}
            </div>
          </section>

          <button className="lc-secondary" onClick={() => setShowOptional((v) => !v)} aria-expanded={showOptional}>
            <span><Icon name={showOptional ? "check" : "plus"} size={15} />{showOptional ? "Optional details" : "Add a little more"}</span>
            <em>{showOptional ? "Close" : "Note · photos · details"}</em>
          </button>
          {showOptional && <section className="lc-optional">
            <label htmlFor="lc-description">A few words about it</label>
            <textarea id="lc-description" value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} />
            <label>Photos · optional</label>
            {photoAdded ? <div className="lc-photo">GARDEN MOMENT · COVER ADDED</div> : <button className="lc-photo-add" onClick={() => setPhotoAdded(true)}><Icon name="image" size={15} /> Add a cover photo <span style={{ color: "#94a294", fontWeight: 400 }}>No upload needed for this preview</span></button>}
            <label htmlFor="lc-welcome">A welcome note</label>
            <input id="lc-welcome" placeholder="A small hello for your guests" />
            {kind === "venue" && <><label htmlFor="lc-contact">Public event contact</label><input id="lc-contact" placeholder="Email or phone (optional)" /></>}
          </section>}
        </section>
        <footer className="lc-sticky">
          {feedback && <p className="lc-feedback" role="status">{feedback}</p>}
          <button className="lc-submit" onClick={onSubmit}>{copy.action}<Icon name="arrow" size={16} /></button>
        </footer>
      </div>
    </main>
  );
}
