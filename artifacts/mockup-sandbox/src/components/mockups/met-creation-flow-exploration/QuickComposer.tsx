import { useState } from "react";
import "./_group.css";

type Kind = "plan" | "hangout" | "venue";

const styles = `
.quick-composer { --paper:#f6f4eb; --card:#fffdf7; --ink:#183d30; --forest:#285744; --leaf:#a8c98b; --mint:#e5efdf; --line:#d9e0d3; --muted:#697b6d; --warm:#ede6d5; min-height:100dvh; background:var(--paper); color:var(--ink); font-family:"DM Sans", "Avenir Next", sans-serif; -webkit-font-smoothing:antialiased; }
.quick-composer * { box-sizing:border-box; }
.qc-shell { position:relative; width:min(100%,480px); min-height:100dvh; margin:0 auto; background:var(--paper); }
.qc-top { height:58px; display:flex; align-items:center; justify-content:space-between; padding:0 20px; border-bottom:1px solid rgba(24,61,48,.1); }
.qc-back,.qc-help { border:0; background:none; color:var(--forest); padding:8px 0; font-size:13px; font-weight:650; cursor:pointer; }
.qc-brand { font-family:Georgia,serif; font-size:22px; letter-spacing:-1px; font-weight:700; color:var(--forest); }
.qc-scroll { max-height:calc(100dvh - 140px); overflow:auto; padding:18px 18px 26px; scrollbar-width:none; }
.qc-scroll::-webkit-scrollbar { display:none; }
.qc-kicker { color:#768576; font-size:10px; line-height:1; letter-spacing:1.45px; text-transform:uppercase; font-weight:700; }
.qc-title { margin:7px 0 4px; font-family:Georgia,serif; font-weight:500; font-size:28px; letter-spacing:-.9px; line-height:1.1; }
.qc-subtitle { margin:0; color:var(--muted); font-size:12px; line-height:18px; }
.qc-types { display:grid; grid-template-columns:repeat(3,1fr); gap:7px; padding:5px; margin:16px 0 13px; border:1px solid var(--line); border-radius:16px; background:#efeee4; }
.qc-type { min-height:57px; border:0; border-radius:11px; background:transparent; color:#68796c; font:inherit; cursor:pointer; transition:transform .18s ease, background .18s ease; }
.qc-type strong { display:block; font-size:12px; line-height:16px; font-weight:700; }
.qc-type small { display:block; margin-top:2px; font-size:9px; line-height:12px; }
.qc-type.active { background:var(--card); color:var(--forest); box-shadow:0 2px 8px rgba(28,55,39,.08); }
.qc-type:active,.qc-button:active,.qc-choice:active { transform:scale(.98); }
.qc-type-note { display:flex; align-items:center; gap:8px; padding:9px 11px; margin-bottom:12px; border-radius:10px; background:var(--mint); color:#315d47; font-size:11px; line-height:15px; }
.qc-type-note b { font-weight:750; }
.qc-main { padding:14px; border:1px solid var(--line); border-radius:17px; background:var(--card); box-shadow:0 7px 22px rgba(35,62,43,.035); }
.qc-label { display:block; margin-bottom:6px; font-size:11px; font-weight:750; color:#344f3e; letter-spacing:.1px; }
.qc-input,.qc-textarea { display:block; width:100%; border:1px solid #e2e5da; border-radius:10px; background:#fffefa; color:var(--ink); outline:none; padding:10px 11px; font:inherit; font-size:13px; transition:border-color .18s ease; }
.qc-input:focus,.qc-textarea:focus { border-color:#75996b; }
.qc-input { height:41px; }
.qc-textarea { resize:vertical; min-height:54px; line-height:18px; }
.qc-field { margin-bottom:12px; }
.qc-row { display:grid; grid-template-columns:.86fr 1.14fr; gap:9px; }
.qc-time { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:42px; width:100%; padding:0 11px; border:1px solid #e2e5da; border-radius:10px; background:#fffefa; color:var(--ink); text-align:left; font:inherit; font-size:12px; cursor:pointer; }
.qc-time strong { font-size:12px; }
.qc-time .qc-arrow { color:#728474; }
.qc-time-options { display:flex; gap:6px; margin-top:7px; animation:qc-in .2s ease both; }
.qc-choice { flex:1; border:1px solid var(--line); border-radius:8px; padding:7px 4px; background:#f7f7ef; color:#536a58; font:inherit; font-size:10px; cursor:pointer; transition:transform .18s ease; }
.qc-choice.selected { background:#e8f0e1; border-color:#89a87a; color:#234c38; font-weight:700; }
.qc-place { display:flex; align-items:center; gap:8px; }
.qc-pin { display:grid; place-items:center; width:31px; height:31px; flex:0 0 auto; border-radius:9px; background:var(--mint); color:var(--forest); font-size:14px; }
.qc-place .qc-input { flex:1; min-width:0; padding-right:6px; padding-left:8px; font-size:11px; }
.qc-rule { display:flex; align-items:flex-start; gap:9px; padding:10px 11px; margin-top:11px; border-radius:11px; background:#f4f5ed; }
.qc-rule-mark { flex:0 0 auto; width:23px; height:23px; display:grid; place-items:center; border-radius:50%; background:#e1ecda; color:#3d6849; font-size:12px; font-weight:800; }
.qc-rule-copy strong { display:block; margin:1px 0 2px; font-size:11px; line-height:14px; }
.qc-rule-copy span { display:block; color:var(--muted); font-size:10px; line-height:14px; }
.qc-people { display:flex; align-items:center; gap:7px; margin-top:9px; }
.qc-friend { display:flex; align-items:center; gap:5px; padding:6px 8px 6px 6px; border:1px solid var(--line); border-radius:20px; background:#fffefa; color:#34503e; font:inherit; font-size:10px; cursor:pointer; }
.qc-friend.on { border-color:#8eaa7c; background:#edf3e8; }
.qc-avatar { width:20px; height:20px; display:grid; place-items:center; border-radius:50%; background:#dfc5a2; color:#543f2b; font-size:8px; font-weight:800; }
.qc-friend:nth-child(2) .qc-avatar { background:#c4d0bb; color:#34543d; }
.qc-invite { margin-top:9px; display:flex; align-items:center; justify-content:space-between; padding:8px 10px; border:1px dashed #b8c6ae; border-radius:10px; background:#fafbf5; color:#3c5c43; font-size:10px; }
.qc-invite button { border:0; background:none; color:#3b6847; font:inherit; font-size:10px; font-weight:750; cursor:pointer; }
.qc-photo { display:flex; justify-content:space-between; align-items:center; padding:9px 10px; border:1px dashed #cbd4c5; border-radius:10px; color:#506c54; font-size:10px; cursor:pointer; background:#fafbf6; }
.qc-photo b { font-size:11px; }
.qc-extra-toggle { width:100%; display:flex; justify-content:space-between; align-items:center; margin-top:10px; padding:11px 2px 4px; border:0; border-top:1px solid #e9e9df; background:none; color:#46634a; text-align:left; font:inherit; font-size:11px; font-weight:750; cursor:pointer; }
.qc-extra-toggle span:last-child { color:#7d8d7b; font-size:16px; transition:transform .2s ease; }
.qc-extra-toggle.open span:last-child { transform:rotate(45deg); }
.qc-extra { padding:9px 0 1px; animation:qc-in .22s ease both; }
.qc-extra .qc-field:last-child { margin-bottom:2px; }
.qc-small-note { margin:4px 0 0; color:#788677; font-size:9px; line-height:13px; }
.qc-footer { position:absolute; z-index:3; bottom:0; left:0; right:0; padding:12px 18px max(14px,env(safe-area-inset-bottom)); border-top:1px solid rgba(24,61,48,.09); background:rgba(246,244,235,.96); backdrop-filter:blur(12px); }
.qc-submit { width:100%; min-height:48px; display:flex; align-items:center; justify-content:center; gap:9px; border:0; border-radius:13px; background:#24563f; color:#fffdf5; font:inherit; font-size:13px; font-weight:750; letter-spacing:.1px; cursor:pointer; transition:transform .18s ease, background .18s ease; }
.qc-submit:hover { background:#1d4935; }
.qc-footer-note { margin-top:6px; color:#7b887b; text-align:center; font-size:9px; line-height:12px; }
.qc-toast { position:fixed; z-index:8; left:50%; bottom:96px; width:max-content; max-width:calc(100% - 32px); transform:translateX(-50%); padding:11px 15px; border-radius:12px; background:#193f30; color:#fffdf5; box-shadow:0 8px 24px rgba(18,48,34,.2); font-size:12px; animation:qc-in .2s ease both; }
.qc-toast.error { background:#7d4238; }
.qc-venue-line { display:flex; align-items:center; gap:7px; color:#456a50; font-size:10px; margin-top:7px; }
@keyframes qc-in { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
@media (min-width:600px) { .quick-composer { padding:28px; background:#eae9df; } .qc-shell { min-height:790px; border:1px solid #d9dfd2; border-radius:25px; overflow:hidden; box-shadow:0 22px 60px rgba(29,55,39,.12); } .qc-scroll { max-height:650px; } }
`;

export function QuickComposer() {
  const [kind, setKind] = useState<Kind>("hangout");
  const [details, setDetails] = useState(false);
  const [timeMenu, setTimeMenu] = useState(false);
  const [time, setTime] = useState("Tomorrow · 7:00 PM");
  const [inviteLink, setInviteLink] = useState(false);
  const [friends, setFriends] = useState<string[]>([]);
  const [photos, setPhotos] = useState(0);
  const [title, setTitle] = useState("Sunday at the gardens");
  const [description, setDescription] = useState("A slow wander through the blooms, then coffee nearby if we're up for it.");
  const [welcome, setWelcome] = useState("Looking forward to exploring together!");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [venueVisibility, setVenueVisibility] = useState<"Public" | "Invite-only">("Public");

  const isPlan = kind === "plan";
  const isVenue = kind === "venue";
  const toggleFriend = (name: string) => setFriends((list) => list.includes(name) ? list.filter((item) => item !== name) : [...list, name]);
  const submit = () => {
    if (!title.trim()) {
      setNotice("Add a name for your gathering first.");
      setNoticeError(true);
      return;
    }
    if (isPlan && friends.length === 0 && !inviteLink) {
      setNotice("Choose a friend or turn on an invite link for your private Plan.");
      setNoticeError(true);
      return;
    }
    setNotice(isVenue ? "Venue event preview saved locally." : `${isPlan ? "Private Plan" : "Public Hangout"} ready to create.`);
    setNoticeError(false);
  };

  return (
    <main className="quick-composer">
      <style>{styles}</style>
      <div className="qc-shell">
        <header className="qc-top">
          <button className="qc-back" onClick={() => setNotice("Back is a local prototype control.")} aria-label="Go back">‹ &nbsp;Back</button>
          <div className="qc-brand">met</div>
          <button className="qc-help" onClick={() => setNotice("Your details stay with the people you choose.")}>Help</button>
        </header>
        <section className="qc-scroll">
          <div className="qc-kicker">A little time together</div>
          <h1 className="qc-title">Make a plan.</h1>
          <p className="qc-subtitle">The good stuff starts with a simple invitation.</p>
          <div className="qc-types" role="tablist" aria-label="Gathering type">
            <button className={`qc-type ${isPlan ? "active" : ""}`} onClick={() => { setKind("plan"); setNotice(""); }} role="tab" aria-selected={isPlan}><strong>Plan</strong><small>Just your people</small></button>
            <button className={`qc-type ${kind === "hangout" ? "active" : ""}`} onClick={() => { setKind("hangout"); setNotice(""); }} role="tab" aria-selected={kind === "hangout"}><strong>Hangout</strong><small>Open to nearby</small></button>
            <button className={`qc-type ${isVenue ? "active" : ""}`} onClick={() => { setKind("venue"); setNotice(""); }} role="tab" aria-selected={isVenue}><strong>Venue Event</strong><small>For venue hosts</small></button>
          </div>
          <div className="qc-type-note">
            <b>{isPlan ? "Private by default" : isVenue ? "For your venue" : "Public, with your say"}</b>
            <span>{isPlan ? "Only invited friends can see or join." : isVenue ? "Publish for guests, or keep it invite-only." : "People request to join; you approve every guest."}</span>
          </div>
          <div className="qc-main">
            <div className="qc-field">
              <label className="qc-label" htmlFor="qc-title">{isVenue ? "Event name" : "What's the plan?"}</label>
              <input id="qc-title" className="qc-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} />
            </div>
            <div className="qc-field">
              <label className="qc-label" htmlFor="qc-description">A few details <span style={{ color: "#8c9889", fontWeight: 500 }}>· optional</span></label>
              <textarea id="qc-description" className="qc-textarea" value={description} onChange={(event) => setDescription(event.target.value)} />
            </div>
            <div className="qc-row">
              <div className="qc-field">
                <span className="qc-label">When</span>
                <button className="qc-time" onClick={() => setTimeMenu((open) => !open)} aria-expanded={timeMenu}><strong>{time}</strong><span className="qc-arrow">⌄</span></button>
                {timeMenu && <div className="qc-time-options">{["Tomorrow · 7:00 PM", "Sat · 10:30 AM", "Sun · 2:00 PM"].map((option) => <button key={option} className={`qc-choice ${time === option ? "selected" : ""}`} onClick={() => { setTime(option); setTimeMenu(false); }}>{option}</button>)}</div>}
              </div>
              <div className="qc-field">
                <span className="qc-label">{isVenue ? "At your venue" : "Where"}</span>
                {isPlan ? <div className="qc-time" style={{ color: "#718071" }}>Add a place <span className="qc-arrow">Optional</span></div> : <div className="qc-place"><span className="qc-pin">⌖</span><input className="qc-input" aria-label="Place" defaultValue={isVenue ? "The Butchart Gardens" : "The Butchart Gardens"} /></div>}
              </div>
            </div>
            {isVenue && <div className="qc-venue-line">Venue owner workflow <span>·</span> The Butchart Gardens</div>}
            {isVenue ? (
              <div className="qc-rule">
                <span className="qc-rule-mark">V</span><div className="qc-rule-copy"><strong>Guest access</strong><span>Choose whether this event appears publicly in Met.</span>
                  <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
                    {(["Public", "Invite-only"] as const).map((option) => <button key={option} className={`qc-choice ${venueVisibility === option ? "selected" : ""}`} onClick={() => setVenueVisibility(option)}>{option}</button>)}
                  </div>
                </div>
              </div>
            ) : isPlan ? (
              <div className="qc-rule">
                <span className="qc-rule-mark">⌑</span>
                <div className="qc-rule-copy"><strong>Invite your people</strong><span>Plans are only visible to the friends you choose.</span>
                  <div className="qc-people">
                    {["Maya", "Theo"].map((name) => <button key={name} className={`qc-friend ${friends.includes(name) ? "on" : ""}`} onClick={() => toggleFriend(name)}><span className="qc-avatar">{name[0]}</span>{name}{friends.includes(name) ? " · Added" : ""}</button>)}
                  </div>
                  <div className="qc-invite"><span>Let friends join from a private link</span><button onClick={() => setInviteLink((on) => !on)}>{inviteLink ? "On ✓" : "Turn on"}</button></div>
                </div>
              </div>
            ) : (
              <div className="qc-rule"><span className="qc-rule-mark">✓</span><div className="qc-rule-copy"><strong>Request to join</strong><span>Anyone can find this Hangout. You approve each request before they join.</span></div></div>
            )}
            <div style={{ marginTop: 11 }}>
              <button className="qc-photo" onClick={() => setPhotos((count) => count >= 10 ? 0 : count + 1)}><span><b>{photos ? `${photos} photo${photos > 1 ? "s" : ""} added` : "Add a photo"}</b><br />{photos ? "Tap to change · Photos are optional" : "A little visual context helps"}</span><span style={{ fontSize: 17 }}>＋</span></button>
            </div>
            <button className={`qc-extra-toggle ${details ? "open" : ""}`} onClick={() => setDetails((open) => !open)} aria-expanded={details}><span>{details ? "Fewer details" : "Optional details"}</span><span>＋</span></button>
            {details && <div className="qc-extra">
              {isPlan && <div className="qc-field"><label className="qc-label" htmlFor="qc-repeat">Repeat</label><select id="qc-repeat" className="qc-input" defaultValue="Does not repeat"><option>Does not repeat</option><option>Every week</option><option>Every month</option></select></div>}
              {isPlan && inviteLink && <div className="qc-field"><label className="qc-label" htmlFor="qc-code">Invite passcode <span style={{ color: "#8c9889", fontWeight: 500 }}>· optional</span></label><input id="qc-code" className="qc-input" placeholder="Add a little extra privacy" /></div>}
              {isVenue && <div className="qc-field"><label className="qc-label" htmlFor="qc-contact">Public contact</label><input id="qc-contact" className="qc-input" placeholder="Phone, website, or email" /><p className="qc-small-note">Shown to guests for this venue event.</p></div>}
              {kind === "hangout" && <div className="qc-field"><label className="qc-label"><input type="checkbox" style={{ accentColor: "#3f704b", marginRight: 7 }} />Only verified explorers can request to join</label><p className="qc-small-note">This option is available to verified hosts.</p></div>}
              <div className="qc-field"><label className="qc-label" htmlFor="qc-welcome">Welcome note <span style={{ color: "#8c9889", fontWeight: 500 }}>· optional</span></label><textarea id="qc-welcome" className="qc-textarea" value={welcome} onChange={(event) => setWelcome(event.target.value)} /><p className="qc-small-note">Shown privately to each person after they join.</p></div>
            </div>}
          </div>
        </section>
        <footer className="qc-footer">
          <button className="qc-submit" onClick={submit}><span>{isVenue ? `Create venue event · ${venueVisibility}` : isPlan ? "Create private Plan" : "Create Hangout"}</span><span aria-hidden="true">→</span></button>
          <div className="qc-footer-note">{isPlan ? "Only your invited friends will see this." : isVenue ? "You can edit venue details after creating." : "Your approval is always needed before anyone joins."}</div>
        </footer>
        {notice && <div role="status" className={`qc-toast ${noticeError ? "error" : ""}`} onClick={() => setNotice("")}>{notice}</div>}
      </div>
    </main>
  );
}
