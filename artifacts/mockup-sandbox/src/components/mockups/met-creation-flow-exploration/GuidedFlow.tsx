import { useState } from "react";

type GatheringType = "plan" | "hangout" | "venue";

const typeCopy: Record<GatheringType, { title: string; descriptor: string; audience: string; action: string }> = {
  plan: {
    title: "Plan",
    descriptor: "A private get-together",
    audience: "Invite only",
    action: "Create private plan",
  },
  hangout: {
    title: "Hangout",
    descriptor: "Open to the Met community",
    audience: "Public · host approval",
    action: "Post hangout",
  },
  venue: {
    title: "Venue Event",
    descriptor: "Hosted by a venue",
    audience: "Public event",
    action: "Create venue event",
  },
};

export function GuidedFlow() {
  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<GatheringType>("hangout");
  const [title, setTitle] = useState("Sunday at the gardens");
  const [description, setDescription] = useState("A slow wander through the blooms, then coffee nearby if we're up for it.");
  const [place, setPlace] = useState("The Butchart Gardens");
  const [time, setTime] = useState("Tomorrow · 7:00 PM");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [inviteChoice, setInviteChoice] = useState<"friends" | "link">("friends");
  const [selectedFriends, setSelectedFriends] = useState<string[]>(["Maya"]);
  const [created, setCreated] = useState(false);
  const [note, setNote] = useState("Looking forward to exploring together!");
  const [recurrence, setRecurrence] = useState("Does not repeat");

  const toggleFriend = (friend: string) =>
    setSelectedFriends((current) => current.includes(friend) ? current.filter((name) => name !== friend) : [...current, friend]);

  const stepLabel = step === 1 ? "The kind of gathering" : step === 2 ? "The when & where" : "Who’s coming";

  return (
    <main className="guided-app">
      <style>{`
        .guided-app {
          --paper: #f5f4eb; --surface: #fffef8; --ink: #173a2d; --forest: #205c43;
          --leaf: #dce9d9; --line: #d9ded1; --quiet: #718176; --sun: #e6b766;
          min-height: 100dvh; color: var(--ink); background:
            radial-gradient(ellipse at 92% 1%, rgba(222,235,217,.66), transparent 35%),
            var(--paper); font-family: "Avenir Next", Avenir, "Trebuchet MS", sans-serif;
          -webkit-font-smoothing: antialiased;
        }
        .guided-app * { box-sizing: border-box; }
        .guided-app button, .guided-app input, .guided-app textarea { font: inherit; }
        .gf-shell { width: min(100%, 430px); min-height: 100dvh; margin: 0 auto; display: flex; flex-direction: column; padding-bottom: 16px; }
        .gf-top { height: 60px; flex: 0 0 60px; display: flex; align-items: center; justify-content: space-between; padding: 0 22px; border-bottom: 1px solid rgba(23,58,45,.08); }
        .gf-brand { display: flex; align-items: center; gap: 9px; font-family: Georgia, serif; font-size: 21px; letter-spacing: -.7px; font-weight: 700; }
        .gf-mark { width: 22px; height: 22px; border-radius: 50% 50% 50% 8px; background: var(--forest); transform: rotate(-12deg); position: relative; }
        .gf-mark:after { content: ""; position: absolute; width: 5px; height: 5px; background: #e5efdc; border-radius: 50%; top: 5px; left: 6px; }
        .gf-save { border: 0; background: transparent; color: var(--quiet); padding: 8px 0; font-size: 12px; cursor: pointer; }
        .gf-content { width: 100%; max-width: 376px; margin: 0 auto; padding: 21px 20px 0; flex: 1; }
        .gf-progress-wrap { margin-bottom: 21px; }
        .gf-progress-meta { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 9px; color: var(--quiet); font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
        .gf-progress-meta strong { color: var(--forest); font-size: 11px; letter-spacing: .02em; text-transform: none; }
        .gf-progress { height: 3px; background: #e3e6dc; border-radius: 5px; overflow: hidden; }
        .gf-progress i { display: block; height: 100%; background: var(--forest); border-radius: inherit; transition: width .28s ease; }
        .gf-summary { min-height: 49px; display: flex; align-items: center; gap: 10px; margin-bottom: 25px; padding: 8px 11px; border: 1px solid var(--line); border-radius: 12px; background: rgba(255,254,248,.76); }
        .gf-summary-icon { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; background: var(--leaf); color: var(--forest); font-size: 15px; }
        .gf-summary-copy { min-width: 0; flex: 1; }
        .gf-summary-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 700; }
        .gf-summary-sub { margin-top: 2px; color: var(--quiet); font-size: 10px; }
        .gf-summary-edit { padding: 6px 1px 6px 8px; border: 0; background: transparent; color: var(--forest); font-size: 11px; font-weight: 700; cursor: pointer; }
        .gf-eyebrow { margin: 0 0 8px; color: var(--forest); font-size: 10px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
        .gf-heading { margin: 0; font: 500 31px/1.08 Georgia, "Times New Roman", serif; letter-spacing: -.8px; }
        .gf-intro { margin: 8px 0 20px; color: var(--quiet); font-size: 12px; line-height: 1.55; }
        .gf-types { display: grid; gap: 9px; }
        .gf-type { width: 100%; min-height: 66px; display: flex; align-items: center; text-align: left; gap: 12px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); cursor: pointer; transition: transform .18s ease, border-color .18s ease, background .18s ease; }
        .gf-type:hover { transform: translateY(-1px); }
        .gf-type.is-selected { border-color: var(--forest); background: #f2f7ef; box-shadow: inset 0 0 0 1px var(--forest); }
        .gf-type-icon { flex: 0 0 38px; height: 38px; display: grid; place-items: center; border-radius: 12px; background: #f0f0e5; color: var(--forest); font-size: 17px; }
        .gf-type-copy { flex: 1; }
        .gf-type-title { display: block; font-size: 13px; font-weight: 700; }
        .gf-type-description { display: block; margin-top: 3px; color: var(--quiet); font-size: 10px; }
        .gf-radio { width: 16px; height: 16px; border: 1px solid #b5c1b5; border-radius: 50%; display: grid; place-items: center; }
        .is-selected .gf-radio { border-color: var(--forest); }
        .is-selected .gf-radio:after { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--forest); }
        .gf-host-note { margin-top: 13px; padding: 10px 12px; border-radius: 11px; background: #eeeee4; color: #687568; font-size: 10px; line-height: 1.5; }
        .gf-label { display: block; margin: 17px 0 7px; font-size: 11px; font-weight: 700; }
        .gf-input, .gf-textarea { width: 100%; border: 1px solid var(--line); border-radius: 12px; padding: 12px 13px; color: var(--ink); background: var(--surface); outline: none; font-size: 12px; }
        .gf-input:focus, .gf-textarea:focus { border-color: #6e9a7c; box-shadow: 0 0 0 3px rgba(32,92,67,.08); }
        .gf-textarea { min-height: 81px; resize: vertical; line-height: 1.5; }
        .gf-place-choice { width: 100%; min-height: 48px; display: flex; justify-content: space-between; align-items: center; padding: 0 12px; border: 1px solid #a8bea9; border-radius: 12px; background: #f5f8f1; color: var(--ink); font-size: 12px; cursor: pointer; }
        .gf-place-choice em { color: var(--forest); font-style: normal; font-size: 10px; }
        .gf-time-list { display: grid; grid-template-columns: repeat(3,1fr); gap: 7px; }
        .gf-time { min-height: 42px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--quiet); font-size: 10px; cursor: pointer; }
        .gf-time.is-selected { border-color: var(--forest); background: var(--leaf); color: var(--ink); font-weight: 700; }
        .gf-section-label { margin: 20px 0 9px; color: var(--quiet); font-size: 10px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
        .gf-audience-card { padding: 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); }
        .gf-audience-head { display: flex; gap: 10px; align-items: flex-start; }
        .gf-audience-badge { width: 30px; height: 30px; flex: 0 0 auto; border-radius: 10px; display: grid; place-items: center; background: var(--leaf); color: var(--forest); font-size: 14px; }
        .gf-audience-title { font-size: 12px; font-weight: 700; }
        .gf-audience-copy { margin-top: 4px; color: var(--quiet); font-size: 10px; line-height: 1.45; }
        .gf-choice-row { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin: 13px 0 0; }
        .gf-choice { min-height: 37px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--quiet); font-size: 10px; cursor: pointer; }
        .gf-choice.is-selected { border-color: var(--forest); background: #f2f7ef; color: var(--forest); font-weight: 700; }
        .gf-friends { display: flex; gap: 7px; margin-top: 11px; }
        .gf-friend { min-height: 33px; padding: 0 10px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); color: var(--quiet); font-size: 10px; cursor: pointer; }
        .gf-friend.is-selected { border-color: var(--forest); background: var(--leaf); color: var(--ink); }
        .gf-detail-toggle { width: 100%; min-height: 47px; display: flex; align-items: center; justify-content: space-between; margin-top: 12px; padding: 0 2px; border: 0; border-bottom: 1px solid var(--line); background: transparent; color: var(--ink); text-align: left; font-size: 11px; font-weight: 700; cursor: pointer; }
        .gf-toggle-mark { color: var(--forest); font-size: 17px; transition: transform .2s ease; }
        .gf-toggle-mark.open { transform: rotate(45deg); }
        .gf-optional { padding: 0 0 3px; animation: gf-in .24s ease both; }
        .gf-microcopy { margin: 5px 0 0; color: var(--quiet); font-size: 10px; line-height: 1.45; }
        .gf-optional-select { width: 100%; min-height: 39px; margin-top: 8px; padding: 0 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: var(--ink); font-size: 10px; }
        .gf-note-input { min-height: 58px; }
        .gf-bottom { margin-top: auto; padding: 16px 20px 6px; border-top: 1px solid rgba(23,58,45,.08); background: linear-gradient(180deg, rgba(245,244,235,0), var(--paper) 20%); }
        .gf-actions { width: min(100%, 376px); margin: 0 auto; display: flex; align-items: center; gap: 12px; }
        .gf-back { min-width: 69px; min-height: 48px; border: 1px solid var(--line); border-radius: 13px; background: var(--surface); color: var(--ink); font-size: 11px; font-weight: 700; cursor: pointer; }
        .gf-next { flex: 1; min-height: 48px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; border-radius: 13px 13px 13px 4px; background: var(--forest); color: #f7f5eb; font-size: 12px; font-weight: 700; cursor: pointer; transition: transform .18s ease, background .18s ease; }
        .gf-next:hover { transform: translateY(-1px); background: #164833; }
        .gf-next-arrow { font-size: 17px; line-height: 1; }
        .gf-trust { margin: 9px 0 0; color: #899389; text-align: center; font-size: 9px; }
        .gf-created { position: fixed; z-index: 5; inset: 0; display: grid; place-items: center; padding: 24px; background: rgba(18,49,37,.36); animation: gf-in .2s ease both; }
        .gf-created-card { width: min(100%, 330px); padding: 26px 23px; border: 1px solid var(--line); border-radius: 22px; background: var(--surface); text-align: center; box-shadow: 0 20px 60px rgba(23,58,45,.14); }
        .gf-created-stamp { width: 48px; height: 48px; margin: 0 auto 13px; display: grid; place-items: center; border-radius: 50%; background: var(--leaf); color: var(--forest); font-size: 19px; }
        .gf-created-card h2 { margin: 0; font: 500 25px Georgia, serif; }
        .gf-created-card p { margin: 9px 0 18px; color: var(--quiet); font-size: 11px; line-height: 1.5; }
        .gf-created-card button { min-height: 42px; padding: 0 20px; border: 0; border-radius: 12px; background: var(--forest); color: #fffef8; font-size: 11px; font-weight: 700; cursor: pointer; }
        @keyframes gf-in { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
        @media (min-width: 600px) {
          .guided-app { padding: 16px; }
          .gf-shell { min-height: min(812px, calc(100dvh - 32px)); border: 1px solid rgba(23,58,45,.1); border-radius: 25px; overflow: hidden; background: var(--paper); box-shadow: 0 20px 70px rgba(30,60,44,.09); }
          .gf-content { padding-top: 22px; }
        }
      `}</style>
      <div className="gf-shell">
        <header className="gf-top">
          <div className="gf-brand"><span className="gf-mark" aria-hidden="true" />met</div>
          <button className="gf-save" onClick={() => setCreated(true)}>Save for later</button>
        </header>
        <section className="gf-content">
          <div className="gf-progress-wrap">
            <div className="gf-progress-meta"><span>{stepLabel}</span><strong>0{step} <span style={{ color: "#9aa59a" }}>/ 03</span></strong></div>
            <div className="gf-progress"><i style={{ width: `${step * 33.333}%` }} /></div>
          </div>
          <div className="gf-summary">
            <div className="gf-summary-icon">{kind === "plan" ? "◒" : kind === "venue" ? "⌂" : "↗"}</div>
            <div className="gf-summary-copy"><div className="gf-summary-title">{title || "Your gathering"}</div><div className="gf-summary-sub">{typeCopy[kind].title} · {time}</div></div>
            {step > 1 && <button className="gf-summary-edit" onClick={() => setStep(1)}>Edit</button>}
          </div>

          {step === 1 && <section key="step-1" style={{ animation: "gf-in .24s ease both" }}>
            <p className="gf-eyebrow">Start with the shape of it</p>
            <h1 className="gf-heading">What are you bringing people together for?</h1>
            <p className="gf-intro">A little context now helps us make the right space for everyone.</p>
            <div className="gf-types">
              {(["plan", "hangout", "venue"] as GatheringType[]).map((item) => (
                <button key={item} className={`gf-type ${kind === item ? "is-selected" : ""}`} onClick={() => setKind(item)} aria-pressed={kind === item}>
                  <span className="gf-type-icon">{item === "plan" ? "◒" : item === "hangout" ? "↗" : "⌂"}</span>
                  <span className="gf-type-copy"><span className="gf-type-title">{typeCopy[item].title}</span><span className="gf-type-description">{typeCopy[item].descriptor}</span></span>
                  <span className="gf-radio" />
                </button>
              ))}
            </div>
            {kind === "venue" && <div className="gf-host-note">For approved venue hosts. This creates a venue-owned Event with public guest settings—not a member Hangout.</div>}
          </section>}

          {step === 2 && <section key="step-2" style={{ animation: "gf-in .24s ease both" }}>
            <p className="gf-eyebrow">A few essentials</p>
            <h1 className="gf-heading">Give it a place<br />and a moment.</h1>
            <p className="gf-intro">The details people need to picture joining in.</p>
            <label className="gf-label" htmlFor="gf-title">{kind === "venue" ? "Event name" : "What should we call it?"}</label>
            <input id="gf-title" className="gf-input" value={title} onChange={(event) => setTitle(event.target.value)} />
            <label className="gf-label" htmlFor="gf-desc">A little more about it</label>
            <textarea id="gf-desc" className="gf-textarea" value={description} onChange={(event) => setDescription(event.target.value)} />
            <div className="gf-section-label">When</div>
            <div className="gf-time-list">
              {["Tomorrow · 7:00 PM", "Sat · 10:30 AM", "Choose a time"].map((option) => <button key={option} className={`gf-time ${time === option ? "is-selected" : ""}`} onClick={() => setTime(option)}>{option}</button>)}
            </div>
            <div className="gf-section-label">{kind === "venue" ? "Venue" : "Meet here"}</div>
            <button className="gf-place-choice" onClick={() => setPlace(place === "The Butchart Gardens" ? "Beacon Hill Park" : "The Butchart Gardens")}>
              <span>{place}</span><em>Change place</em>
            </button>
            <p className="gf-microcopy">{kind === "plan" ? "Place is optional for a private Plan." : kind === "hangout" ? "A selected place helps guests know where to meet." : "Your venue is shown as the Event host."}</p>
          </section>}

          {step === 3 && <section key="step-3" style={{ animation: "gf-in .24s ease both" }}>
            <p className="gf-eyebrow">Set the guest experience</p>
            <h1 className="gf-heading">Who gets to join?</h1>
            <p className="gf-intro">The audience is different for each kind of gathering.</p>
            {kind === "plan" ? <div className="gf-audience-card">
              <div className="gf-audience-head"><span className="gf-audience-badge">◇</span><div><div className="gf-audience-title">A private Plan</div><div className="gf-audience-copy">Only invited friends can see this. Choose people or make a private invite link.</div></div></div>
              <div className="gf-choice-row">
                <button className={`gf-choice ${inviteChoice === "friends" ? "is-selected" : ""}`} onClick={() => setInviteChoice("friends")}>Choose friends</button>
                <button className={`gf-choice ${inviteChoice === "link" ? "is-selected" : ""}`} onClick={() => setInviteChoice("link")}>Invite link</button>
              </div>
              {inviteChoice === "friends" ? <div className="gf-friends">{["Maya", "Theo", "Rina"].map((friend) => <button key={friend} className={`gf-friend ${selectedFriends.includes(friend) ? "is-selected" : ""}`} onClick={() => toggleFriend(friend)}>{selectedFriends.includes(friend) ? "✓ " : "+ "}{friend}</button>)}</div> : <p className="gf-microcopy">A private invitation link can be shared with the people you choose.</p>}
            </div> : kind === "hangout" ? <div className="gf-audience-card">
              <div className="gf-audience-head"><span className="gf-audience-badge">↗</span><div><div className="gf-audience-title">Public Hangout</div><div className="gf-audience-copy">Anyone on Met can find it and request to join. You review each request before they’re in.</div></div></div>
              <p className="gf-microcopy" style={{ marginTop: 12, color: "#205c43", fontWeight: 700 }}>Public · request-to-join approval</p>
            </div> : <div className="gf-audience-card">
              <div className="gf-audience-head"><span className="gf-audience-badge">⌂</span><div><div className="gf-audience-title">For venue hosts</div><div className="gf-audience-copy">Guests can discover and RSVP to your venue Event. Capacity, reminders and publishing are managed by your venue.</div></div></div>
              <label className="gf-label" htmlFor="gf-capacity">Guest capacity <span style={{ color: "#8a968a", fontWeight: 400 }}>· optional</span></label>
              <input id="gf-capacity" className="gf-input" placeholder="No limit" />
            </div>}
            <button className="gf-detail-toggle" onClick={() => setDetailsOpen((open) => !open)} aria-expanded={detailsOpen}>
              <span>{detailsOpen ? "A little extra" : "Add optional details"}</span><span className={`gf-toggle-mark ${detailsOpen ? "open" : ""}`}>＋</span>
            </button>
            {detailsOpen && <div className="gf-optional">
              {kind !== "hangout" && <><label className="gf-label" htmlFor="gf-repeat">Repeat</label><select className="gf-optional-select" id="gf-repeat" value={recurrence} onChange={(event) => setRecurrence(event.target.value)}><option>Does not repeat</option><option>Every week</option><option>Every month</option></select></>}
              {kind === "venue" && <><label className="gf-label" htmlFor="gf-contact">Public contact</label><input id="gf-contact" className="gf-input" placeholder="Website or email" /></>}
              <label className="gf-label" htmlFor="gf-note">Welcome note</label>
              <textarea id="gf-note" className="gf-textarea gf-note-input" value={note} onChange={(event) => setNote(event.target.value)} />
              <p className="gf-microcopy">Shown privately to each person after they join.</p>
            </div>}
          </section>}
        </section>
        <footer className="gf-bottom">
          <div className="gf-actions">
            {step > 1 && <button className="gf-back" onClick={() => setStep(step - 1)}>Back</button>}
            <button className="gf-next" onClick={() => step < 3 ? setStep(step + 1) : setCreated(true)}>
              {step < 3 ? <>Continue <span className="gf-next-arrow">→</span></> : typeCopy[kind].action}
            </button>
          </div>
          <p className="gf-trust">{step < 3 ? "Your choices stay here as you move through the steps." : kind === "plan" ? "Only your invited friends will see this Plan." : kind === "hangout" ? "Guests request to join; you decide who’s accepted." : "Venue-host controls are only available to approved hosts."}</p>
        </footer>
      </div>
      {created && <div className="gf-created" role="dialog" aria-modal="true" aria-label="Prototype confirmation">
        <div className="gf-created-card"><div className="gf-created-stamp">✓</div><h2>{step === 3 ? "Ready when you are." : "Saved for later."}</h2><p>{step === 3 ? `${typeCopy[kind].title} details are together. This is a local prototype—nothing has been published.` : "Your choices are kept in this prototype session."}</p><button onClick={() => setCreated(false)}>Back to my draft</button></div>
      </div>}
    </main>
  );
}
