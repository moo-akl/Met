import { useMemo, useRef, useState, type CSSProperties } from "react";

type SourceScreen = {
  id: string;
  label: string;
  file: string;
  defaultHeadline: string;
  defaultSupport: string;
};

type CaptionPair = { name: string; headline: string; support: string };

const sources: SourceScreen[] = [
  { id: "home", label: "Home", file: "store-home-current.jpg", defaultHeadline: "Make your city feel smaller.", defaultSupport: "Remember the people you meet, right where life happens." },
  { id: "venue", label: "Venue profile", file: "store-venue-current.jpg", defaultHeadline: "Find your kind of place.", defaultSupport: "Discover neighborhood spots and the people who love them." },
  { id: "checkin", label: "Venue check-in", file: "store-checkin-current.jpg", defaultHeadline: "Show up. Check in. Belong.", defaultSupport: "Mark a real visit and join a venue's community." },
  { id: "community", label: "Visitor community", file: "store-leaderboard-current.jpg", defaultHeadline: "Good places bring us together.", defaultSupport: "See the community that gathers around local favorites." },
  { id: "encounters", label: "Recent encounters", file: "store-encounters-current.jpg", defaultHeadline: "A familiar face, remembered.", defaultSupport: "Keep track of the people you cross paths with." },
  { id: "detail", label: "Encounter detail", file: "store-encounter-detail-current.jpg", defaultHeadline: "Choose when to connect.", defaultSupport: "Send a request when a shared moment feels like more." },
  { id: "reveal", label: "Mutual reveal request", file: "store-reveal-current.jpg", defaultHeadline: "Connection, both ways.", defaultSupport: "Reveal profiles only when you're both ready." },
  { id: "connection", label: "Connection profile", file: "store-connection-current.jpg", defaultHeadline: "Keep the good people close.", defaultSupport: "Remember what you share and pick up where you left off." },
  { id: "chat", label: "Chat", file: "store-chat-current.jpg", defaultHeadline: "Let a good hello continue.", defaultSupport: "Start a conversation after you choose to connect." },
  { id: "profile", label: "Personal profile", file: "store-profile-current.jpg", defaultHeadline: "Show the real you.", defaultSupport: "Share your interests and the places you love." },
  { id: "events", label: "Events", file: "store-events-current.jpg", defaultHeadline: "Find something worth going out for.", defaultSupport: "Explore local events from venues and your community." },
  { id: "plans", label: "Plans", file: "store-plans-current.jpg", defaultHeadline: "Make room for your people.", defaultSupport: "Plan good days with the friends you already know." },
  { id: "hangouts", label: "Hangouts", file: "store-hangouts-current.jpg", defaultHeadline: "Good company, close by.", defaultSupport: "Discover small gatherings hosted by your community." },
];

const captionPairs: CaptionPair[] = [
  { name: "A little closer", headline: "Make your city feel smaller.", support: "Remember the people you meet, right where life happens." },
  { name: "Choose connection", headline: "Good moments. Your call.", support: "Keep track of encounters and connect when it feels right." },
  { name: "Local favorites", headline: "Find your kind of place.", support: "Discover neighborhood spots and the communities around them." },
  { name: "Good plans ahead", headline: "Find something worth going out for.", support: "Explore local events, private plans, and nearby Hangouts." },
];

const presets = [
  { id: "app", label: "App Store", descriptor: "6.9-inch", width: 1320, height: 2868 },
  { id: "play", label: "Google Play", descriptor: "Phone", width: 1080, height: 2400 },
] as const;

const looks = [
  { id: "paper", label: "Warm paper", background: "#f5f0e5", ink: "#18382d", accent: "#43c957", soft: "#e6ecd9" },
  { id: "leaf", label: "Leafy green", background: "#dcebd6", ink: "#17382c", accent: "#286c46", soft: "#f1f1df" },
  { id: "citrus", label: "Citrus pop", background: "#f4e5a9", ink: "#293c2d", accent: "#f3a930", soft: "#fff6d7" },
  { id: "rose", label: "Rosy hour", background: "#f3ded5", ink: "#442c2b", accent: "#d26756", soft: "#fff1e7" },
] as const;

const imagePath = (file: string) => `/__mockup/images/${file}`;

export function ScreenshotStudio() {
  const [selectedId, setSelectedId] = useState("home");
  const [headline, setHeadline] = useState(sources[0].defaultHeadline);
  const [support, setSupport] = useState(sources[0].defaultSupport);
  const [presetId, setPresetId] = useState<"app" | "play">("app");
  const [lookId, setLookId] = useState<(typeof looks)[number]["id"]>("paper");
  const [showScreenFrame, setShowScreenFrame] = useState(true);
  const [exportState, setExportState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [sourceExportState, setSourceExportState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const artboardRef = useRef<HTMLDivElement>(null);

  const selected = sources.find((source) => source.id === selectedId) ?? sources[0];
  const preset = presets.find((item) => item.id === presetId) ?? presets[0];
  const look = looks.find((item) => item.id === lookId) ?? looks[0];
  const artboardWidth = preset.width / 4;
  const artboardHeight = preset.height / 4;
  const filename = useMemo(() => `met-${selected.id}-${preset.id}-screenshot`, [selected.id, preset.id]);

  function chooseSource(source: SourceScreen) {
    setSelectedId(source.id);
    setHeadline(source.defaultHeadline);
    setSupport(source.defaultSupport);
  }

  function applyCaption(pair: CaptionPair) {
    setHeadline(pair.headline);
    setSupport(pair.support);
  }

  async function exportArtwork() {
    if (!artboardRef.current) return;
    setExportState("busy");
    try {
      const moduleUrl: string = "https://esm.sh/html-to-image@1.11.13";
      const { toPng } = await import(
        /* @vite-ignore */
        moduleUrl
      ) as { toPng: (element: HTMLElement, options: Record<string, unknown>) => Promise<string> };
      const dataUrl = await toPng(artboardRef.current, {
        pixelRatio: 4,
        cacheBust: true,
        width: artboardWidth,
        height: artboardHeight,
        skipFonts: false,
      });
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = dataUrl;
      link.click();
      setExportState("done");
      window.setTimeout(() => setExportState("idle"), 2200);
    } catch (error) {
      console.error("Could not export screenshot artwork", error);
      setExportState("error");
    }
  }

  async function exportSourceScreen() {
    setSourceExportState("busy");
    try {
      const response = await fetch(imagePath(selected.file));
      if (!response.ok) {
        throw new Error(`Screenshot image request failed: ${response.status}`);
      }
      const image = await response.blob();
      const objectUrl = URL.createObjectURL(image);
      const link = document.createElement("a");
      link.download = `met-${selected.id}-screen.jpg`;
      link.href = objectUrl;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setSourceExportState("done");
      window.setTimeout(() => setSourceExportState("idle"), 2200);
    } catch (error) {
      console.error("Could not download the original app screenshot", error);
      setSourceExportState("error");
    }
  }

  return (
    <main className="met-studio">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600;700;800&family=Fraunces:opsz,wght@9..144,600;9..144,700&display=swap');
        .met-studio { --paper:#f5f2e9; --paper-deep:#eae6d9; --ink:#17382e; --muted:#738078; --green:#45c85b; --line:#d9ded2; min-height:100vh; background:radial-gradient(ellipse at 78% 0%,#e5eddd 0,transparent 36%),#f7f6f0; color:var(--ink); font-family:'DM Sans',sans-serif; padding:0 28px 38px; }
        .met-studio * { box-sizing:border-box; }
        .studio-topbar { height:76px; display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid #e2e5dc; max-width:1440px; margin:0 auto; }
        .studio-brand { display:flex; align-items:center; gap:11px; font-weight:800; letter-spacing:-.04em; font-size:19px; }
        .brand-mark { width:31px; height:31px; border-radius:10px 10px 10px 3px; display:grid; place-items:center; background:var(--green); color:#163c2b; font-weight:800; font-size:14px; box-shadow:inset 0 0 0 1px #399d4e; }
        .brand-divider { height:22px; width:1px; background:#ccd4c8; margin:0 4px; }
        .brand-product { color:#66736a; font-size:12px; font-weight:600; letter-spacing:.01em; }
        .top-meta { display:flex; align-items:center; gap:9px; color:#68756c; font-size:11px; }
        .live-dot { width:7px; height:7px; border-radius:50%; background:#4bbf66; box-shadow:0 0 0 4px #dceede; }
        .studio-intro { max-width:1440px; margin:0 auto; padding:28px 0 21px; display:flex; align-items:flex-end; justify-content:space-between; gap:22px; }
        .eyebrow { font-family:'DM Mono',monospace; text-transform:uppercase; color:#62806c; letter-spacing:.12em; font-size:10px; font-weight:500; display:flex; align-items:center; gap:8px; }
        .eyebrow-line { display:inline-block; width:20px; height:1px; background:#77a280; }
        .studio-intro h1 { margin:7px 0 0; font:600 clamp(27px,3.2vw,40px)/1.04 'Fraunces',serif; letter-spacing:-.035em; color:#173b30; }
        .intro-note { max-width:310px; color:#78847a; font-size:12px; line-height:1.55; margin:0 0 3px; }
        .workspace { max-width:1440px; margin:0 auto; display:grid; grid-template-columns:minmax(328px,390px) minmax(380px,1fr); gap:25px; align-items:start; }
        .control-rail { display:flex; flex-direction:column; gap:13px; }
        .control-card { border:1px solid #e0e3da; background:rgba(255,255,251,.8); border-radius:17px; padding:15px; box-shadow:0 7px 20px rgba(48,67,47,.035); }
        .card-heading { display:flex; justify-content:space-between; align-items:center; margin-bottom:11px; }
        .card-heading h2 { margin:0; font-size:13px; letter-spacing:-.015em; font-weight:800; }
        .step-tag { font:10px 'DM Mono',monospace; color:#98a199; letter-spacing:.08em; }
        .source-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:7px; }
        .source-option { min-width:0; border:1px solid #e5e7df; background:#fbfaf5; border-radius:11px; padding:6px; text-align:left; cursor:pointer; display:flex; align-items:center; gap:8px; color:#526058; transition:transform .18s ease,border-color .18s ease,background .18s ease,box-shadow .18s ease; }
        .source-option:hover { transform:translateY(-2px); border-color:#8db597; }
        .source-option.active { border-color:#428c58; background:#edf5e9; color:#183d2f; box-shadow:0 0 0 1px #428c5820; }
        .source-thumb { width:27px; height:38px; object-fit:cover; object-position:top; border-radius:5px; background:#e9eadf; flex:none; }
        .source-name { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:10px; font-weight:700; }
        .source-index { display:block; font:9px 'DM Mono',monospace; color:#9ba39a; margin-top:3px; }
        .readonly-note { display:flex; align-items:flex-start; gap:7px; margin:10px 1px 0; color:#7b857d; font-size:10px; line-height:1.45; }
        .readonly-note svg { flex:none; margin-top:1px; color:#699276; }
        .field-label { display:block; font:10px 'DM Mono',monospace; letter-spacing:.06em; text-transform:uppercase; color:#748078; margin:10px 0 6px; }
        .text-field { width:100%; border:1px solid #e0e4da; border-radius:10px; padding:10px 11px; resize:vertical; min-height:43px; background:#fbfaf6; color:#203c31; font:600 12px/1.4 'DM Sans',sans-serif; outline:none; transition:border-color .16s,box-shadow .16s; }
        .text-field:focus { border-color:#69a878; box-shadow:0 0 0 3px #78b98622; }
        textarea.text-field { min-height:54px; font-weight:500; }
        .caption-row { display:flex; gap:6px; margin-top:10px; }
        .caption-chip { border:1px solid #dfe5d9; background:#f4f7ee; color:#42604b; border-radius:99px; padding:7px 9px; font-size:9px; font-weight:700; white-space:nowrap; cursor:pointer; transition:background .15s,transform .15s; }
        .caption-chip:hover { background:#e5efdc; transform:translateY(-1px); }
        .preset-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .preset-card { cursor:pointer; text-align:left; border:1px solid #dfe3d9; background:#fbfaf5; border-radius:11px; padding:10px; color:#667169; transition:.18s ease; }
        .preset-card:hover { border-color:#9ab69c; }
        .preset-card.active { background:#edf5e9; border-color:#488a57; color:#244c35; }
        .preset-title { display:block; font-weight:800; font-size:11px; }
        .preset-sub { display:block; margin-top:4px; font-size:9px; color:#869188; }
        .preset-dim { display:block; margin-top:8px; font:9px 'DM Mono',monospace; color:#728076; }
        .look-options { display:grid; grid-template-columns:repeat(4,1fr); gap:7px; }
        .look-button { border:1px solid #e0e3da; border-radius:10px; padding:6px 5px 7px; background:#fbfaf5; cursor:pointer; color:#657169; transition:transform .16s,border-color .16s; }
        .look-button:hover { transform:translateY(-2px); }
        .look-button.active { border-color:#4d885a; box-shadow:0 0 0 1px #4d885a25; }
        .look-swatch { height:24px; border-radius:6px; margin-bottom:5px; display:block; border:1px solid #00000010; }
        .look-name { display:block; font-size:8px; font-weight:700; white-space:nowrap; }
        .preview-panel { overflow:hidden; min-height:680px; border:1px solid #dfe4d9; border-radius:20px; background:#ebece3; position:relative; }
        .preview-toolbar { height:52px; border-bottom:1px solid #dce1d6; padding:0 17px; display:flex; align-items:center; justify-content:space-between; background:#f4f4ed; }
        .preview-label { display:flex; align-items:center; gap:8px; font-size:11px; font-weight:800; color:#536157; }
        .preview-label svg { color:#67836c; }
        .preview-tools { display:flex; align-items:center; gap:8px; }
        .frame-toggle { cursor:pointer; border:1px solid #d9dfd4; border-radius:99px; padding:5px 8px; color:#506657; font:9px 'DM Mono',monospace; background:#fafaf5; }
        .frame-toggle:hover { border-color:#8db597; background:#edf5e9; }
        .dimension-pill { border:1px solid #d9dfd4; border-radius:99px; padding:5px 8px; color:#7b867c; font:9px 'DM Mono',monospace; background:#fafaf5; }
        .preview-stage { min-height:628px; padding:22px 22px 25px; display:flex; justify-content:center; align-items:flex-start; background-image:radial-gradient(#bac4b5 0.7px,transparent 0.7px); background-size:17px 17px; }
        .artboard-wrap { position:relative; filter:drop-shadow(0 14px 24px rgba(44,62,44,.18)); transition:transform .25s ease; transform-origin:top center; }
        .artboard { width:330px; height:717px; overflow:hidden; position:relative; display:flex; flex-direction:column; align-items:center; text-align:center; padding:24px 25px 20px; background:var(--art-bg); color:var(--art-ink); }
        .artboard::before { content:''; position:absolute; width:190px; height:190px; border-radius:50%; top:-88px; right:-72px; background:var(--art-accent); opacity:.18; }
        .artboard::after { content:''; position:absolute; width:115px; height:115px; border:1px solid var(--art-ink); opacity:.12; border-radius:50%; left:-57px; bottom:91px; }
        .art-brand { position:relative; z-index:1; display:flex; align-items:center; gap:6px; align-self:flex-start; font-size:12px; font-weight:800; letter-spacing:-.04em; }
        .art-brand-mark { width:17px; height:17px; display:grid; place-items:center; background:var(--art-accent); color:var(--art-ink); border-radius:5px 5px 5px 1px; font-size:9px; }
        .art-copy { position:relative; z-index:1; width:100%; margin-top:21px; }
        .art-kicker { display:inline-flex; align-items:center; gap:5px; border-radius:99px; padding:5px 9px; background:var(--art-soft); color:var(--art-ink); font:8px 'DM Mono',monospace; letter-spacing:.11em; text-transform:uppercase; }
        .art-headline { margin:11px 0 6px; font:700 27px/1.03 'Fraunces',serif; letter-spacing:-.045em; color:var(--art-ink); overflow-wrap:anywhere; }
        .art-support { margin:0 auto; max-width:254px; font:500 10px/1.42 'DM Sans',sans-serif; color:color-mix(in srgb,var(--art-ink),transparent 16%); }
        .phone-capture { position:relative; z-index:1; flex:1; min-height:0; width:100%; margin-top:16px; border-radius:17px; overflow:hidden; border:3px solid rgba(255,255,255,.72); background:#eeeae0; box-shadow:0 8px 22px rgba(26,49,33,.14); }
        .phone-capture.frameless { border:0; border-radius:0; box-shadow:none; }
        .phone-capture img { display:block; width:100%; height:100%; object-fit:contain; object-position:center; background:var(--art-soft); }
        .art-footer { position:relative; z-index:1; width:100%; display:flex; align-items:center; justify-content:space-between; margin-top:12px; font:8px 'DM Mono',monospace; letter-spacing:.025em; color:color-mix(in srgb,var(--art-ink),transparent 26%); }
        .art-footer-mark { display:inline-flex; align-items:center; gap:4px; }
        .art-footer-dot { width:5px; height:5px; background:var(--art-accent); border-radius:50%; }
        .export-row { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:0 17px 15px; }
        .export-hint { color:#78857b; font-size:10px; line-height:1.4; }
        .export-actions { display:flex; align-items:center; gap:9px; }
        .source-export-button { cursor:pointer; border:1px solid #ccd7c9; border-radius:11px; background:#f8f9f3; color:#345542; padding:11px 13px; display:flex; align-items:center; gap:7px; font:700 10px 'DM Sans',sans-serif; transition:background .15s,border-color .15s; white-space:nowrap; }
        .source-export-button:hover:not(:disabled) { background:#edf5e9; border-color:#8db597; }
        .source-export-button:disabled { opacity:.68; cursor:wait; }
        .export-button { cursor:pointer; border:0; border-radius:11px; background:#214c37; color:#f9f8ee; padding:12px 15px; display:flex; align-items:center; gap:8px; font:700 11px 'DM Sans',sans-serif; box-shadow:0 4px 0 #133925; transition:transform .15s,background .15s,box-shadow .15s; white-space:nowrap; }
        .export-button:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 6px 0 #133925; background:#2a6043; }
        .export-button:active:not(:disabled) { transform:translateY(2px); box-shadow:0 2px 0 #133925; }
        .export-button:disabled { opacity:.72; cursor:wait; }
        .export-status { font-size:9px; color:#698071; margin-top:7px; min-height:13px; }
        .studio-footer { max-width:1440px; margin:16px auto 0; display:flex; align-items:center; justify-content:space-between; color:#9aa198; font:9px 'DM Mono',monospace; }
        .footer-stamp { color:#6d8070; }
        @keyframes arrive { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        .control-rail,.preview-panel { animation:arrive .42s ease both; }
        .preview-panel { animation-delay:.07s; }
        @media (min-width:1100px) { .artboard { transform:scale(1); } }
        @media (max-width:900px) {
          .met-studio { padding:0 18px 28px; }
          .workspace { grid-template-columns:minmax(290px,355px) minmax(330px,1fr); gap:15px; }
          .preview-panel { min-height:660px; }
          .preview-stage { padding-left:10px; padding-right:10px; }
        }
        @media (max-width:700px) {
          .met-studio { padding:0 14px 24px; }
          .studio-topbar { height:64px; }
          .studio-intro { display:block; padding:23px 0 18px; }
          .intro-note { margin-top:9px; }
          .workspace { display:flex; flex-direction:column; }
          .control-rail,.preview-panel { width:100%; }
          .preview-panel { min-height:0; }
          .preview-stage { min-height:0; padding:18px 10px 22px; overflow:hidden; }
          .artboard-wrap { transform:scale(min(1, calc((100vw - 66px) / 330))); margin-bottom:calc((min(1, (100vw - 66px) / 330) - 1) * 717px); }
          .export-row { margin:0 12px 13px; }
          .studio-footer { padding:0 2px; }
        }
        @media (max-width:390px) { .source-grid { grid-template-columns:1fr 1fr; } .caption-row { gap:4px; } .caption-chip { padding:7px 7px; font-size:8px; } .export-hint { max-width:130px; } .export-row { align-items:flex-start; flex-wrap:wrap; } .export-actions { margin-left:auto; } }
        @media (prefers-reduced-motion:reduce) { .met-studio *, .met-studio *::before, .met-studio *::after { animation-duration:.01ms !important; animation-iteration-count:1 !important; scroll-behavior:auto !important; transition-duration:.01ms !important; } }
      `}</style>

      <header className="studio-topbar">
        <div className="studio-brand">
          <span className="brand-mark">M</span><span>met</span><span className="brand-divider" />
          <span className="brand-product">Screenshot Studio</span>
        </div>
        <div className="top-meta"><span className="live-dot" /> Creative workspace <span aria-hidden="true">·</span> Local export</div>
      </header>

      <section className="studio-intro">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> Store artboard / 01</div>
          <h1>Give a good first impression.</h1>
        </div>
        <p className="intro-note">Turn real Met moments into store-ready stories. Set the scene, find the words, and make it yours.</p>
      </section>

      <div className="workspace">
        <aside className="control-rail" aria-label="Screenshot artwork controls">
          <section className="control-card">
            <div className="card-heading"><h2>01 / Pick a moment</h2><span className="step-tag">13 SCREENS</span></div>
            <div className="source-grid">
              {sources.map((source, index) => (
                <button key={source.id} type="button" className={`source-option ${selectedId === source.id ? "active" : ""}`} onClick={() => chooseSource(source)} aria-pressed={selectedId === source.id}>
                  <img className="source-thumb" src={imagePath(source.file)} alt="" />
                  <span><span className="source-name">{source.label}</span><span className="source-index">SCREEN {String(index + 1).padStart(2, "0")}</span></span>
                </button>
              ))}
            </div>
            <p className="readonly-note">
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><path d="M5.5 7V4.8a2.5 2.5 0 0 1 5 0V7" stroke="currentColor" strokeWidth="1.4"/></svg>
              Captured sample screens from Met. Source images stay unchanged; your copy and styling live in the artwork.
            </p>
          </section>

          <section className="control-card">
            <div className="card-heading"><h2>02 / Find the words</h2><span className="step-tag">YOUR STORY</span></div>
            <label className="field-label" htmlFor="studio-headline">Headline</label>
            <input id="studio-headline" className="text-field" maxLength={58} value={headline} onChange={(event) => setHeadline(event.target.value)} />
            <label className="field-label" htmlFor="studio-support">Supporting line</label>
            <textarea id="studio-support" className="text-field" maxLength={110} value={support} onChange={(event) => setSupport(event.target.value)} />
            <div className="caption-row" aria-label="Starting caption pairs">
              {captionPairs.map((pair) => <button type="button" key={pair.name} className="caption-chip" onClick={() => applyCaption(pair)}>{pair.name}</button>)}
            </div>
          </section>

          <section className="control-card">
            <div className="card-heading"><h2>03 / Set the format</h2><span className="step-tag">STORE SIZE</span></div>
            <div className="preset-grid">
              {presets.map((item) => (
                <button type="button" key={item.id} className={`preset-card ${presetId === item.id ? "active" : ""}`} onClick={() => setPresetId(item.id)} aria-pressed={presetId === item.id}>
                  <span className="preset-title">{item.label}</span><span className="preset-sub">{item.descriptor}</span><span className="preset-dim">{item.width} × {item.height} px</span>
                </button>
              ))}
            </div>
          </section>

          <section className="control-card">
            <div className="card-heading"><h2>04 / Pick a backdrop</h2><span className="step-tag">THE FEEL</span></div>
            <div className="look-options">
              {looks.map((item) => (
                <button key={item.id} type="button" className={`look-button ${lookId === item.id ? "active" : ""}`} onClick={() => setLookId(item.id)} aria-pressed={lookId === item.id}>
                  <span className="look-swatch" style={{ background: `linear-gradient(135deg,${item.background} 0 68%,${item.accent} 68% 100%)` }} />
                  <span className="look-name">{item.label}</span>
                </button>
              ))}
            </div>
          </section>
        </aside>

        <section className="preview-panel" aria-label="Live screenshot artwork preview">
          <div className="preview-toolbar">
            <div className="preview-label">
              <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.3"/><path d="M5 5h6M5 8h6M5 11h3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/></svg>
              Live artwork preview
            </div>
            <div className="preview-tools">
              <button
                type="button"
                className="frame-toggle"
                aria-pressed={!showScreenFrame}
                onClick={() => setShowScreenFrame((current) => !current)}
              >
                {showScreenFrame ? "Hide frame" : "Show frame"}
              </button>
              <span className="dimension-pill">{preset.width} × {preset.height}</span>
            </div>
          </div>
          <div className="preview-stage">
            <div className="artboard-wrap">
              <div
                ref={artboardRef}
                className="artboard"
                style={{ width: artboardWidth, height: artboardHeight, "--art-bg": look.background, "--art-ink": look.ink, "--art-accent": look.accent, "--art-soft": look.soft } as CSSProperties}
              >
                <div className="art-brand"><span className="art-brand-mark">M</span> met</div>
                <div className="art-copy">
                  <span className="art-kicker"><span className="art-footer-dot" /> PEOPLE, PLACES, MOMENTS</span>
                  <h2 className="art-headline">{headline || "Your next good story."}</h2>
                  <p className="art-support">{support || "Meet the people and places that make a city feel like yours."}</p>
                </div>
                <div className={`phone-capture ${showScreenFrame ? "" : "frameless"}`}><img src={imagePath(selected.file)} alt={`${selected.label} from the Met app`} /></div>
                <div className="art-footer"><span className="art-footer-mark"><span className="art-footer-dot" /> REAL MOMENTS, YOUR WAY</span><span>met</span></div>
              </div>
            </div>
          </div>
          <div className="export-row">
            <div>
              <div className="export-hint">Artwork PNG includes captions · Raw app screenshot downloads without the frame</div>
              <div className="export-status" role="status">{exportState === "busy" ? "Preparing your artboard…" : exportState === "done" ? "Saved. Your artwork is ready." : exportState === "error" ? "Export failed. Check the preview and try again." : `File: ${filename}.png`}</div>
              {sourceExportState !== "idle" && (
                <div className="export-status" role="status">
                  {sourceExportState === "busy" ? "Preparing original screenshot…" : sourceExportState === "done" ? "Original screenshot downloaded." : "Original screenshot download failed. Try again."}
                </div>
              )}
            </div>
            <div className="export-actions">
              <button type="button" className="source-export-button" onClick={exportSourceScreen} disabled={sourceExportState === "busy"} aria-label={`Download the original ${selected.label} screenshot without the artwork frame`}>
                {sourceExportState === "busy" ? "Preparing…" : "Download app screen"}
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.5v7m0 0 2.8-2.8M8 9.5 5.2 6.7M3 10.5v2.2c0 .7.6 1.3 1.3 1.3h7.4c.7 0 1.3-.6 1.3-1.3v-2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </button>
              <button type="button" className="export-button" onClick={exportArtwork} disabled={exportState === "busy"}>
                {exportState === "busy" ? "Making PNG…" : exportState === "done" ? "PNG saved" : "Export PNG"}
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.5v7m0 0 2.8-2.8M8 9.5 5.2 6.7M3 10.5v2.2c0 .7.6 1.3 1.3 1.3h7.4c.7 0 1.3-.6 1.3-1.3v-2.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </button>
            </div>
          </div>
        </section>
      </div>

      <footer className="studio-footer"><span>MET / STORE CREATIVE</span><span className="footer-stamp">Make room for a real hello.</span></footer>
    </main>
  );
}

export default ScreenshotStudio;
