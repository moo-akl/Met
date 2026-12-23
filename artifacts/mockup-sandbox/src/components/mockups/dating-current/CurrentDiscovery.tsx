import { useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Heart,
  Home,
  MoreHorizontal,
  Pause,
  RotateCcw,
  UserRound,
  UsersRound,
  X,
  Pencil,
} from "lucide-react";
import "./_group.css";

const photo = "/__mockup/images/park-app.png";

export function CurrentDiscovery() {
  const [notice, setNotice] = useState("");
  const showAction = (action: string) => {
    setNotice(action);
    window.setTimeout(() => setNotice(""), 1800);
  };

  return (
    <main className="dating-current discovery-screen">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">M</span>
          <span>Dating</span>
        </div>
        <button className="header-edit" aria-label="Edit Dating profile">
          <Pencil size={19} />
        </button>
      </header>

      <div className="discovery-scroll">
        <section className="discovery-heading">
          <div className="heading-copy">
            <h1>People nearby</h1>
            <p>
              Like someone to connect. A match happens only when you both like
              each other.
            </p>
          </div>
          <div className="shortcut-row" aria-label="Dating shortcuts">
            <button className="shortcut" aria-label="Likes You">
              <Heart size={16} />
            </button>
            <button className="shortcut" aria-label="Recent Passes">
              <RotateCcw size={15} />
            </button>
            <button className="shortcut" aria-label="Pause Dating">
              <Pause size={15} />
            </button>
          </div>
        </section>

        <article className="candidate">
          <div className="photo-wrap">
            <img src={photo} alt="Sample Dating profile photo" />
            <button className="more-button" aria-label="More profile options">
              <MoreHorizontal size={21} />
            </button>
          </div>

          <div className="candidate-info">
            <div className="candidate-title-row">
              <h2>Maya, 28</h2>
              <span className="distance">About 3 km away</span>
            </div>
            <div className="trust-row">
              <span className="trust-badge"><span>✓</span> Trust score&nbsp; 86</span>
              <span className="review-count">12 reviews</span>
            </div>
            <p className="bio">
              I love finding little cafés, live music, and a good reason to
              explore a new part of the city.
            </p>
            <div className="prompt-card">
              <span>MY PERFECT DAY</span>
              <p>A slow morning, a walk somewhere new, and dinner with friends.</p>
            </div>
            <div className="interests">
              <span>Live music</span><span>City walks</span><span>Coffee</span>
            </div>
          </div>
        </article>
      </div>

      <div className="floating-actions">
        <button onClick={() => showAction("Passed for now")} aria-label="Pass">
          <X size={34} />
        </button>
        <button onClick={() => showAction("Like sent")} aria-label="Like">
          <Heart size={30} />
        </button>
      </div>
      {notice ? <div className="action-notice">{notice}</div> : null}

      <nav className="tab-bar" aria-label="Main navigation">
        <div><Home size={21} /><span>Home</span></div>
        <div><UsersRound size={21} /><span>Connections</span></div>
        <div className="active"><Heart size={21} /><span>Dating</span></div>
        <div><CalendarDays size={21} /><span>Events</span></div>
        <div><UserRound size={21} /><span>Profile</span></div>
      </nav>

      <style>{`
        .discovery-screen {
          display:flex; flex-direction:column; height:844px; min-height:844px;
          max-width:390px; margin:0 auto; overflow:hidden; position:relative;
          background:var(--met-bg); color:var(--met-ink); font-family:var(--met-font);
        }
        .app-header {
          height:58px; flex:none; display:flex; align-items:center; justify-content:space-between;
          padding:0 20px; background:var(--met-card); border-bottom:1px solid var(--met-line);
        }
        .brand { display:flex; align-items:center; gap:9px; font-size:18px; font-weight:700; letter-spacing:-.3px; }
        .brand-mark {
          width:30px; height:30px; border:1.5px solid var(--met-green); border-radius:50%;
          color:var(--met-green); display:grid; place-items:center; font-size:14px; font-weight:700;
        }
        .header-edit {
          border:0; background:transparent; color:var(--met-ink); width:34px; height:34px;
          display:grid; place-items:center;
        }
        .discovery-scroll { flex:1; overflow:auto; padding:12px 20px 120px; scrollbar-width:none; }
        .discovery-scroll::-webkit-scrollbar { display:none; }
        .discovery-heading { display:flex; align-items:center; gap:10px; margin-bottom:12px; }
        .heading-copy { flex:1; min-width:0; }
        .heading-copy h1 { margin:0; font-size:23px; line-height:29px; letter-spacing:-.6px; font-weight:700; }
        .heading-copy p { margin:3px 0 0; color:var(--met-muted); font-size:12px; line-height:17px; }
        .shortcut-row { display:flex; gap:5px; flex:none; }
        .shortcut {
          width:34px; height:34px; border:1px solid var(--met-line); border-radius:50%;
          display:grid; place-items:center; color:var(--met-green); background:var(--met-card);
        }
        .candidate { overflow:visible; }
        .photo-wrap {
          height:574px; position:relative; overflow:hidden; border-radius:26px;
          background:#d9ded5;
        }
          .photo-wrap img { width:100%; height:100%; object-fit:cover; object-position:center 28%; display:block; }
        .photo-wrap:after {
          content:""; position:absolute; inset:0; pointer-events:none;
          background:linear-gradient(180deg,rgba(0,0,0,.26),transparent 20%,transparent 65%,rgba(0,0,0,.36));
        }
        .more-button {
          position:absolute; top:14px; left:14px; z-index:2; width:38px; height:38px;
          border:0; border-radius:50%; display:grid; place-items:center; color:white; background:#0007;
        }
        .candidate-info { padding:14px 6px 16px; display:flex; flex-direction:column; gap:9px; }
        .candidate-title-row { display:flex; justify-content:space-between; gap:8px; align-items:center; }
        .candidate-title-row h2 { margin:0; font-size:21px; line-height:26px; }
        .distance { color:var(--met-muted); font-size:12px; white-space:nowrap; }
        .trust-row { display:flex; align-items:center; gap:8px; }
        .trust-badge {
          display:inline-flex; gap:5px; align-items:center; color:var(--met-ink); font-size:11px;
          font-weight:700; background:var(--met-green-soft); border-radius:14px; padding:5px 9px;
        }
        .trust-badge span { color:#245a35; }
        .review-count { color:var(--met-muted); font-size:11px; }
        .bio { margin:0; color:var(--met-muted); font-size:14px; line-height:20px; }
        .prompt-card { border-radius:14px; background:#eeeee7; padding:11px 12px; }
        .prompt-card span { color:var(--met-green); font-size:10px; font-weight:700; letter-spacing:.5px; }
        .prompt-card p { margin:5px 0 0; font-size:13px; line-height:18px; }
        .interests { display:flex; flex-wrap:wrap; gap:6px; }
        .interests span { background:#eeeee7; border-radius:14px; padding:6px 10px; font-size:11px; }
        .floating-actions {
          position:absolute; z-index:5; bottom:94px; left:0; right:0; height:60px;
          display:flex; align-items:center; justify-content:center; gap:52px; pointer-events:none;
        }
        .floating-actions button {
          width:58px; height:58px; border:0; padding:0; background:transparent; pointer-events:auto;
          display:grid; place-items:center; cursor:pointer;
        }
        .floating-actions button:first-child { color:var(--met-danger); }
        .floating-actions button:last-child { color:var(--met-green); }
        .action-notice {
          position:absolute; z-index:6; left:50%; transform:translateX(-50%); bottom:156px;
          border-radius:18px; background:var(--met-deep-green); color:white; padding:9px 16px;
          font-size:12px; box-shadow:0 6px 18px #0002;
        }
        .tab-bar {
          position:relative; z-index:4; height:84px; flex:none; border-top:1px solid var(--met-line);
          background:var(--met-bg); display:grid; grid-template-columns:repeat(5,1fr); align-items:center;
          padding:5px 4px 8px;
        }
        .tab-bar div { display:flex; flex-direction:column; align-items:center; gap:3px; color:var(--met-muted); font-size:10px; }
        .tab-bar .active { color:var(--met-green); }
        @media (max-height:780px) {
          .discovery-screen { height:780px; min-height:780px; }
          .photo-wrap { height:520px; }
        }
      `}</style>
    </main>
  );
}
