import { useState, type ReactNode } from "react";

type IconName = "heart" | "rotate" | "x" | "map" | "spark" | "shield" | "users" | "calendar" | "home" | "user" | "close" | "arrow";

function Icon({ name, size = 18, stroke = "currentColor" }: { name: IconName; size?: number; stroke?: string }) {
  const paths: Record<IconName, ReactNode> = {
    heart: <path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.6 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z" />,
    rotate: <><path d="M3 12a9 9 0 0 1 15.4-6.4L21 8" /><path d="M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16" /><path d="M3 21v-5h5" /></>,
    x: <><path d="m18 6-12 12M6 6l12 12" /></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" /><path d="M9 3v15m6-12v15" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21v-2a7 7 0 0 1 14 0v2" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

type Profile = { name: string; age: number; distance: string; bio: string; prompt: string; answer: string; interests: string[]; note: string };
const profiles: Profile[] = [
  {
    name: "Maya", age: 26, distance: "1.3 km away",
    bio: "Architect. Always chasing better light.",
    prompt: "A small thing that makes me happy",
    answer: "A new city, no plans, and finding the place everyone local seems to know.",
    interests: ["Independent bookshops", "Sunday walks", "Live jazz"],
    note: "You both love finding the local place.",
  },
  {
    name: "Elena", age: 31, distance: "2.3 km away",
    bio: "I collect dinner-party recipes and stories from people I’ve just met.",
    prompt: "My perfect day",
    answer: "A market in the morning, something simmering by six, friends around the table.",
    interests: ["Cooking together", "Art museums", "Long dinners"],
    note: "You both make time for long dinners.",
  },
  {
    name: "Nora", age: 29, distance: "3.4 km away",
    bio: "A regular at the tiny cinema on 8th. Always up for a post-film debrief.",
    prompt: "I’m hoping to meet someone who…",
    answer: "Can make an ordinary Tuesday feel like a story worth telling.",
    interests: ["Small cinemas", "Ceramics", "City wandering"],
    note: "You both love discovering neighborhood spots.",
  },
];

export function DatingHome() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [overlay, setOverlay] = useState<"likes" | "passes" | null>(null);
  const [notice, setNotice] = useState("");
  const profile = profiles[activeIndex];
  const act = (kind: "Like" | "Pass") => {
    setNotice(kind === "Like" ? `You liked ${profile.name}.` : `${profile.name} passed for now.`);
    setActiveIndex((current) => (current + 1) % profiles.length);
    window.setTimeout(() => setNotice(""), 2200);
  };

  return (
    <main className="met-dating">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap');
        .met-dating, .met-dating * { box-sizing:border-box; }
        .met-dating { --paper:#faf8f3; --card:#fffefa; --ink:#26352e; --muted:#788078; --line:#e7e5dc; --green:#23865d; --green-deep:#176746; --mint:#e9f2e8; --sand:#f3eee3; position:relative; width:100%; max-width:430px; height:100dvh; min-height:100dvh; max-height:100dvh; margin:0 auto; color:var(--ink); background:var(--paper); font-family:'DM Sans',sans-serif; display:flex; flex-direction:column; overflow:hidden; }
        .met-dating:before { content:""; position:fixed; inset:0; pointer-events:none; opacity:.11; z-index:0; background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.72' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.13'/%3E%3C/svg%3E"); }
        .met-dating > * { z-index:1; }
        .dating-header { height:61px; flex:none; padding:0 21px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid rgba(38,53,46,.07); }
        .dating-brand { font-family:'Instrument Serif',serif; color:var(--green); font-size:32px; letter-spacing:-1.8px; line-height:1; }
        .dating-header-right { display:flex; align-items:center; gap:9px; }
        .header-icon { border:1px solid var(--line); border-radius:50%; height:36px; width:36px; background:var(--card); display:grid; place-items:center; color:#567061; cursor:pointer; transition:transform .18s,background .18s; }
        .header-icon:hover { transform:translateY(-2px); background:#f0f5ed; }
        .discovery-scroll { flex:1; min-height:0; overflow-y:auto; scrollbar-width:none; padding:0 8px 132px; }
        .discovery-scroll::-webkit-scrollbar { display:none; }
        .sort-label { position:absolute; z-index:3; top:14px; right:14px; display:flex; align-items:center; gap:5px; color:#526358; background:rgba(250,249,243,.84); border:1px solid rgba(255,255,255,.75); border-radius:20px; padding:7px 10px; backdrop-filter:blur(8px); font-size:9px; font-weight:600; white-space:nowrap; }
        .profile-photo-wrap { position:relative; height:clamp(540px, calc(100dvh - 195px), 700px); border-radius:18px; overflow:hidden; background:#d9d8ce; box-shadow:0 12px 30px rgba(43,54,43,.12); }
        .profile-photo { width:100%; height:100%; object-fit:cover; object-position:center 42%; display:block; }
        .photo-shade { position:absolute; inset:0; background:linear-gradient(180deg,rgba(19,29,23,.36) 0%,rgba(19,29,23,.08) 20%,transparent 38%,transparent 58%,rgba(19,29,23,.58) 100%); }
        .photo-caption { position:absolute; left:17px; right:17px; top:18px; color:white; display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
        .photo-name { font-family:'Instrument Serif',serif; font-size:35px; line-height:1; letter-spacing:-.45px; margin:0; font-weight:400; text-shadow:0 2px 14px rgba(0,0,0,.18); }
        .photo-meta { margin-top:5px; font-size:11px; font-weight:500; letter-spacing:.01em; opacity:.94; }
        .photo-trust-pill { position:absolute; z-index:3; right:14px; bottom:14px; }
        .context-pill { display:inline-flex; align-items:center; gap:5px; padding:7px 9px; border:1px solid rgba(255,255,255,.4); border-radius:30px; background:rgba(250,249,243,.17); backdrop-filter:blur(8px); color:white; font-size:9px; font-weight:600; white-space:nowrap; }
        .photo-action-controls { position:absolute; z-index:6; left:50%; right:auto; bottom:calc(76px + env(safe-area-inset-bottom)); transform:translateX(-50%); display:flex; justify-content:center; align-items:center; gap:18px; }
        .photo-action-group { display:flex; align-items:center; }
        .profile-details { padding:12px 2px 0; }
        .profile-bio { color:#536057; font-size:12px; line-height:1.42; margin:0 0 9px; }
        .interest-row { display:flex; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:10px; }
        .interest-chip { border-radius:18px; background:#edf1e9; color:#526453; font-size:9px; line-height:1; padding:7px 9px; letter-spacing:.01em; }
        .prompt-block { border-left:2px solid #74a37e; padding:0 0 0 10px; margin:9px 0 3px; }
        .prompt-label { text-transform:uppercase; letter-spacing:.13em; color:#738575; font-size:8px; font-weight:700; margin:0 0 4px; }
        .prompt-answer { font-family:'Instrument Serif',serif; color:#34443a; font-size:17px; line-height:1.15; margin:0; }
        .dating-footer { flex:none; padding:7px 18px calc(8px + env(safe-area-inset-bottom)); background:rgba(250,248,243,.97); border-top:1px solid rgba(38,53,46,.07); }
        .action-button { cursor:pointer; display:flex; align-items:center; justify-content:center; border-radius:50%; transition:transform .17s,background .17s; }
        .action-button:active { transform:scale(.94); }
        .pass-button { width:49px; height:49px; border:1px solid rgba(255,255,255,.85); color:#fff; background:rgba(35,53,43,.48); backdrop-filter:blur(8px); box-shadow:0 5px 16px rgba(0,0,0,.18); }
        .like-button { width:57px; height:57px; border:0; color:#fffefa; background:var(--green); box-shadow:0 7px 15px rgba(35,134,93,.22); }
        .like-button:hover { background:var(--green-deep); }
        .bottom-nav { display:grid; grid-template-columns:repeat(5,1fr); align-items:center; margin:0 -18px; padding:9px 5px 0; }
        .nav-item { border:0; padding:0; background:transparent; display:flex; flex-direction:column; align-items:center; gap:3px; color:#9a9d94; font:500 8px 'DM Sans',sans-serif; cursor:pointer; }
        .nav-item.active { color:var(--green); font-weight:700; }
        .nav-heart { width:30px; height:24px; display:grid; place-items:center; border-radius:14px; }
        .nav-item.active .nav-heart { background:#e8f1e6; }
        .status-toast { position:absolute; z-index:7; left:50%; bottom:calc(165px + env(safe-area-inset-bottom)); transform:translateX(-50%); border-radius:22px; background:#294a39; color:white; padding:10px 17px; box-shadow:0 8px 22px rgba(31,52,38,.2); white-space:nowrap; font-size:11px; animation:toastIn .2s ease-out both; }
        @keyframes toastIn { from { opacity:0; transform:translate(-50%,6px); } to { opacity:1; transform:translate(-50%,0); } }
        .overlay-backdrop { position:absolute; inset:0; z-index:8; background:rgba(28,40,33,.28); display:flex; align-items:flex-end; }
        .shortcut-sheet { width:100%; border-radius:22px 22px 0 0; background:var(--paper); padding:12px 21px calc(20px + env(safe-area-inset-bottom)); box-shadow:0 -12px 40px rgba(34,46,37,.16); animation:sheetUp .24s ease-out both; }
        @keyframes sheetUp { from { opacity:.7; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
        .sheet-handle { width:35px; height:4px; border-radius:4px; background:#d8d8cf; margin:0 auto 17px; }
        .sheet-title-row { display:flex; justify-content:space-between; align-items:center; }
        .sheet-title { margin:0; font-family:'Instrument Serif',serif; font-size:26px; font-weight:400; }
        .sheet-close { border:0; background:#efeee7; color:#59655c; width:31px; height:31px; display:grid; place-items:center; border-radius:50%; cursor:pointer; }
        .sheet-copy { font-size:11px; color:var(--muted); margin:6px 0 14px; }
        .shortcut-entry { display:flex; align-items:center; gap:12px; padding:12px 0; border-top:1px solid var(--line); }
        .shortcut-avatar { width:39px; height:39px; object-fit:cover; border-radius:50%; }
        .shortcut-person { flex:1; font-size:12px; font-weight:700; }
        .shortcut-person small { display:block; font-weight:400; color:var(--muted); font-size:10px; margin-top:3px; }
        .shortcut-state { color:var(--green); font-size:9px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; }
        @media (min-width:600px) { .met-dating { min-height:844px; border-radius:25px; box-shadow:0 20px 70px rgba(34,46,37,.14); } }
        @media (max-height:740px) { .profile-photo-wrap { height:clamp(480px, calc(100dvh - 175px), 620px); } .profile-details { padding-top:9px; } .profile-bio { margin-bottom:7px; } }
      `}</style>

      <header className="dating-header">
        <div className="dating-brand" aria-label="Met">met</div>
        <div className="dating-header-right">
          <button className="header-icon" aria-label="Likes you" title="Likes you" onClick={() => setOverlay("likes")}><Icon name="heart" size={16} /></button>
          <button className="header-icon" aria-label="Recent passes" title="Recent passes" onClick={() => setOverlay("passes")}><Icon name="rotate" size={15} /></button>
        </div>
      </header>

      <section className="discovery-scroll">
        <article aria-label={`Profile for ${profile.name}`}>
          <div className="profile-photo-wrap">
            <img className="profile-photo" src="/__mockup/images/met-appstore-encounter-portrait.jpg" alt={`${profile.name}, a nearby member`} />
            <div className="photo-shade" />
            <div className="sort-label"><Icon name="map" size={12} /> Closest first</div>
            <div className="photo-caption">
              <div><h2 className="photo-name">{profile.name}, {profile.age}</h2><div className="photo-meta">{profile.distance} · Nearby</div></div>
            </div>
            <div className="context-pill photo-trust-pill" role="note" aria-label="Identity verified; trust score 92" title="Identity verified; trust score 92"><Icon name="shield" size={12} /> Trust 92</div>
          </div>
          <div className="profile-details">
            <p className="profile-bio">{profile.bio}</p>
            <div className="interest-row" aria-label="Interests">
              {profile.interests.map((interest) => <span className="interest-chip" key={interest}>{interest}</span>)}
            </div>
            <div className="prompt-block">
              <p className="prompt-label">{profile.prompt}</p>
              <p className="prompt-answer">“{profile.answer}”</p>
            </div>
            <p style={{ color: "#849084", fontSize: 9, margin: "8px 0 2px", lineHeight: 1.4 }}>{profile.note} · A more human introduction, by design.</p>
          </div>
        </article>
      </section>

      <div className="photo-action-controls" aria-label="Profile actions">
        <div className="photo-action-group">
          <button className="action-button pass-button" aria-label="Pass on profile" onClick={() => act("Pass")}><Icon name="x" size={22} /></button>
        </div>
        <div className="photo-action-group">
          <button className="action-button like-button" aria-label="Like profile" onClick={() => act("Like")}><Icon name="heart" size={23} stroke="white" /></button>
        </div>
      </div>

      <footer className="dating-footer">
        <nav className="bottom-nav" aria-label="Main navigation">
          <button className="nav-item" aria-label="Home" onClick={() => setNotice("Home is a separate space in Met.")}><Icon name="home" size={18} /><span>Home</span></button>
          <button className="nav-item" aria-label="Connections" onClick={() => setNotice("Matches belong in Connections.")}><Icon name="users" size={18} /><span>Connections</span></button>
          <button className="nav-item active" aria-current="page" aria-label="Dating"><span className="nav-heart"><Icon name="heart" size={17} /></span><span>Dating</span></button>
          <button className="nav-item" aria-label="Events" onClick={() => setNotice("Events are waiting in their own space.")}><Icon name="calendar" size={18} /><span>Events</span></button>
          <button className="nav-item" aria-label="Profile" onClick={() => setNotice("Your profile is a separate space in Met.")}><Icon name="user" size={18} /><span>Profile</span></button>
        </nav>
      </footer>

      {notice && <div className="status-toast" role="status">{notice}</div>}

      {overlay && (
        <div className="overlay-backdrop" onClick={() => setOverlay(null)}>
          <section className="shortcut-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="sheet-title-row">
              <h2 className="sheet-title" id="sheet-title">{overlay === "likes" ? "Likes you" : "Recent passes"}</h2>
              <button className="sheet-close" onClick={() => setOverlay(null)} aria-label="Close"><Icon name="close" size={16} /></button>
            </div>
            <p className="sheet-copy">{overlay === "likes" ? "A quiet peek at people who have shown interest." : "A little room to reconsider someone you passed."}</p>
            {(overlay === "likes" ? ["Elliot", "Sam"] : ["Jules", "Ari"]).map((name, i) => (
              <div className="shortcut-entry" key={name}>
                <img className="shortcut-avatar" src="/__mockup/images/met-appstore-encounter-portrait.jpg" alt="" />
                <div className="shortcut-person">{name}<small>{i === 0 ? "A thoughtful answer caught your eye." : "A few shared interests nearby."}</small></div>
                <span className="shortcut-state">{overlay === "likes" ? "Interested" : "Passed"}</span>
              </div>
            ))}
            <p style={{ color: "#818980", fontSize: 9, lineHeight: 1.45, margin: "12px 0 0" }}>This is a local prototype preview. No profile activity is being sent or saved.</p>
          </section>
        </div>
      )}
    </main>
  );
}
