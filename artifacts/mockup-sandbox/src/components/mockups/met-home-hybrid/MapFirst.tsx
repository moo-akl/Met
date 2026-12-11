import { useState, type CSSProperties } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, ChevronRight, CircleUserRound, Clock3, Coffee, Compass, Eye, EyeOff, Maximize2, UsersRound, X } from "lucide-react";

const ink = "#203C30";
const paper = "#F7F5EF";
const green = "#3DCC44";

export function MapFirst() {
  const [visible, setVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [selected, setSelected] = useState("");
  const [activeTab, setActiveTab] = useState("Home");
  const [placeOpen, setPlaceOpen] = useState(false);

  return (
    <main style={{ ...s.screen, background: paper }}>
      <header style={s.header}>
        <div style={s.brand}>
          <img src="/__mockup/images/met-icon.png" alt="Met" style={s.logo} />
          <span style={s.wordmark}>met</span>
        </div>
        <button onClick={() => setVisible(!visible)} aria-label={visible ? "Pause visibility" : "Turn visibility on"} style={s.visibility}>
          <span style={{ ...s.liveDot, background: visible ? green : "#9A9D91" }} />
          <span>{visible ? "Visible" : "Paused"}</span>
          {visible ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>
      </header>

      <section style={s.intro}>
        <div>
          <div style={s.eyebrow}>YOUR NEARBY</div>
          <h1 style={s.headline}>A little closer.</h1>
        </div>
        <div style={s.countBlock}>
          <strong style={s.count}>2</strong>
          <span style={s.countLabel}>people<br />within 50 m</span>
        </div>
      </section>

      <section style={{ ...s.map, height: expanded ? 900 : 780 }} aria-label="Map showing nearby area">
        <svg viewBox="0 0 390 440" preserveAspectRatio="xMidYMid slice" style={s.mapSvg} role="img" aria-label="Local map with roads, a park, and two nearby people">
          <rect width="390" height="440" fill="#EAE9DE" />
          <path d="M0 35L390 110M-25 275L400 192M75 0L155 440M306-20L245 460" stroke="#D9D8CE" strokeWidth="23" fill="none" />
          <path d="M0 35L390 110M-25 275L400 192M75 0L155 440M306-20L245 460" stroke="#F9F7F0" strokeWidth="16" fill="none" />
          <path d="M0 121L390 310M-30 360L388 72M200-10L356 448M12 0L-9 430" stroke="#D3D2C8" strokeWidth="12" fill="none" />
          <path d="M0 121L390 310M-30 360L388 72M200-10L356 448M12 0L-9 430" stroke="#FAF8F2" strokeWidth="8" fill="none" />
          <path d="M24 164l56-26 27 14 20 58-40 39-50-12-19-36z" fill="#DCE7D3" />
          <path d="M256 274l51-29 40 12 17 49-32 40-59-4-26-34z" fill="#DCE7D3" />
          <path d="M205 24l28-15 30 12-8 38-34 14-27-19z" fill="#E0E9D8" />
          <path d="M135 193c22-31 48-42 77-34s43 34 35 61-29 48-62 44-63-31-50-71z" fill="#D5E4CC" opacity=".72" />
          <g fill="#C4C1B4" fontFamily="'DM Sans', 'Avenir Next', sans-serif" fontSize="9" letterSpacing=".5">
            <text x="96" y="97">ASH STREET</text><text x="285" y="125" textAnchor="end">WILLOW AVE</text>
            <text x="96" y="317">GARDEN LANE</text><text x="285" y="225" textAnchor="end">MARKET ST</text>
            <text x="94" y="211" fill="#7F9276">OAK PARK</text><text x="285" y="319" fill="#7F9276" textAnchor="end">POCKET GARDEN</text>
            <text x="190" y="108" textAnchor="middle">NORTH WALK</text><text x="220" y="365">RIVER ROAD</text>
          </g>
          <g transform="translate(192 212)">
            <circle r="39" fill="#3DCC44" opacity=".13" />
            <circle r="23" fill="#3DCC44" opacity=".18" />
            <circle r="8" fill="#245A35" stroke="#FFFDF8" strokeWidth="3" />
          </g>
          {visible && <>
            <g transform="translate(140 177)">
              <circle r="16" fill="#FFFDF8" stroke="#FFFDF8" strokeWidth="5" />
              <circle r="16" fill="#245A35" />
              <text textAnchor="middle" y="4" fill="#FFFDF8" fontSize="10" fontWeight="700">J</text>
            </g>
            <g transform="translate(230 246)">
              <circle r="16" fill="#FFFDF8" stroke="#FFFDF8" strokeWidth="5" />
              <circle r="16" fill="#B7C891" />
              <text textAnchor="middle" y="4" fill="#203C30" fontSize="10" fontWeight="700">M</text>
            </g>
          </>}
          <g transform="translate(70 280)">
            <path d="M0 0c-8-10-12-15-12-21a12 12 0 1 1 24 0C12-15 8-10 0 0z" fill="#B6A77E" />
            <circle cy="-21" r="3" fill="#F7F5EF" />
          </g>
        </svg>
        <div style={s.mapTopline}>
          <span style={s.mapArea}><Compass size={13} /> North Quarter</span>
          <button onClick={() => setExpanded(!expanded)} aria-label={expanded ? "Collapse map" : "Expand map"} style={s.expand}><Maximize2 size={15} /></button>
        </div>
        <div style={s.mapCaption}><span style={s.locDot} />Approximate locations · only visible to you</div>
      </section>

      <section style={s.next}>
        <div style={s.nextCopy}>
          <span style={s.nextKicker}>YOUR NEXT STEP</span>
          <span style={s.nextTitle}>{selected ? `${selected} is taking shape` : "Nothing planned yet."}</span>
          <span style={s.nextHint}>{selected ? "Make it easy for someone nearby to join." : "Make a little room for a real-life hello."}</span>
        </div>
        <button onClick={() => setChooser(true)} style={s.cta}>
          <span>{selected ? "Continue" : "Make a plan"}</span><ArrowUpRight size={18} />
        </button>
      </section>

      <section style={s.nearby} aria-label="Featured nearby place">
        <div style={s.nearbyHeading}>
          <span style={s.nextKicker}>A GOOD PLACE TO START</span>
          <h2 style={s.nearbyTitle}>Around the corner</h2>
        </div>
        <div style={s.placeCard}>
          <div style={s.placeIcon}><Coffee size={20} strokeWidth={1.8} /></div>
          <div style={s.placeCopy}>
            <strong style={s.placeName}>Orchard &amp; Elm</strong>
            <span style={s.placeMeta}>Neighbourhood café <i style={s.placeMetaDot} /> 180 m</span>
            <span style={s.placeCaption}>Coffee &amp; pastries by the park.</span>
          </div>
          <button onClick={() => setPlaceOpen(true)} style={s.placeLink}>
            Explore places <ArrowRight size={15} />
          </button>
        </div>
      </section>

      <nav style={s.nav} aria-label="Main navigation">
        {[
          { label: "Home", icon: <Compass size={20} strokeWidth={1.8} /> },
          { label: "Connections", icon: <UsersRound size={20} strokeWidth={1.8} /> },
          { label: "Events", icon: <CalendarDays size={19} strokeWidth={1.8} /> },
          { label: "Profile", icon: <CircleUserRound size={20} strokeWidth={1.8} /> },
        ].map((item) => <button key={item.label} onClick={() => setActiveTab(item.label)} style={{ ...s.navItem, color: activeTab === item.label ? ink : "#8D9489" }}>
          <span style={{ ...s.navIcon, color: activeTab === item.label ? "#245A35" : "#92978F" }}>{item.icon}</span>
          <span style={{ fontWeight: activeTab === item.label ? 650 : 500 }}>{item.label}</span>
        </button>)}
      </nav>

      {chooser && <div style={s.scrim} onClick={() => setChooser(false)}>
        <div role="dialog" aria-modal="true" aria-label="Choose what to plan" style={s.sheet} onClick={(e) => e.stopPropagation()}>
          <div style={s.sheetHandle} />
          <div style={s.sheetHeading}>
            <div><span style={s.nextKicker}>START SOMETHING SMALL</span><h2 style={s.sheetTitle}>What sounds good?</h2></div>
            <button onClick={() => setChooser(false)} aria-label="Close chooser" style={s.close}><X size={19} /></button>
          </div>
          {[
            { name: "Plan", detail: "A simple idea for later", icon: <Clock3 size={18} strokeWidth={1.8} /> },
            { name: "Hangout", detail: "Invite someone to join you", icon: <UsersRound size={18} strokeWidth={1.8} /> },
            { name: "Event", detail: "Bring a few people together", icon: <CalendarDays size={18} strokeWidth={1.8} /> },
          ].map(({ name, detail, icon }) => <button key={name} onClick={() => { setSelected(name); setChooser(false); }} style={s.choice}>
            <span style={s.choiceGlyph}>{icon}</span><span style={s.choiceText}><strong>{name}</strong><small>{detail}</small></span><ChevronRight size={18} color="#899287" />
          </button>)}
          <p style={s.sheetFoot}>Only share what you choose.</p>
        </div>
      </div>}
      {placeOpen && <div style={s.scrim} onClick={() => setPlaceOpen(false)}>
        <div role="dialog" aria-modal="true" aria-label="Orchard and Elm" style={s.placeDialog} onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setPlaceOpen(false)} aria-label="Close place details" style={s.close}><X size={19} /></button>
          <div style={s.placeDialogIcon}><Coffee size={22} strokeWidth={1.8} /></div>
          <span style={s.nextKicker}>NEAR YOU · 180 M</span>
          <h2 style={s.sheetTitle}>Orchard &amp; Elm</h2>
          <p style={s.placeDescription}>A neighborhood café just beyond Oak Park. A good spot to pause, or start a small plan.</p>
          <button onClick={() => setPlaceOpen(false)} style={s.placeDone}>Back to nearby</button>
        </div>
      </div>}
    </main>
  );
}

const s: Record<string, CSSProperties> = {
  screen: { width: "100%", maxWidth: 390, height: "auto", minHeight: "max(1400px, 100dvh)", margin: "0 auto", color: ink, fontFamily: "'DM Sans', 'Avenir Next', sans-serif", overflow: "hidden", position: "relative", display: "flex", flexDirection: "column", boxSizing: "border-box" },
  header: { height: 62, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 23px 0" },
  brand: { display: "flex", alignItems: "center", gap: 8 },
  logo: { width: 29, height: 29, borderRadius: 9, objectFit: "cover" },
  wordmark: { fontSize: 24, lineHeight: 1, letterSpacing: -1.5, fontWeight: 750 },
  visibility: { border: "1px solid #DDE1D5", background: "#FDFCFA", borderRadius: 22, padding: "8px 11px", display: "flex", alignItems: "center", gap: 7, color: ink, fontSize: 12, fontWeight: 600 },
  liveDot: { width: 7, height: 7, borderRadius: "50%" },
  intro: { display: "flex", alignItems: "end", justifyContent: "space-between", padding: "12px 24px 15px", flexShrink: 0 },
  eyebrow: { fontSize: 9, letterSpacing: 1.55, fontWeight: 700, color: "#708075", marginBottom: 4 },
  headline: { fontSize: 26, letterSpacing: -1.1, lineHeight: 1.08, margin: 0, fontWeight: 650 },
  countBlock: { display: "flex", alignItems: "center", gap: 7, paddingBottom: 1 },
  count: { fontSize: 31, lineHeight: 1, letterSpacing: -1.3, fontWeight: 650 },
  countLabel: { fontSize: 10, lineHeight: 1.25, color: "#657469" },
  map: { margin: "0 14px", borderRadius: 18, overflow: "hidden", position: "relative", flex: "0 0 auto", minHeight: 420, transition: "height .25s ease", boxShadow: "0 7px 22px rgba(39,56,42,.09)" },
  mapSvg: { width: "100%", height: "100%", display: "block" },
  mapTopline: { position: "absolute", left: 12, right: 12, top: 12, display: "flex", justifyContent: "space-between", alignItems: "center" },
  mapArea: { height: 33, borderRadius: 18, display: "flex", gap: 6, alignItems: "center", padding: "0 11px", background: "rgba(255,253,248,.94)", color: ink, fontSize: 11, fontWeight: 650, boxShadow: "0 2px 8px rgba(32,60,48,.08)" },
  expand: { height: 35, width: 35, border: 0, borderRadius: 12, display: "grid", placeItems: "center", background: "rgba(255,253,248,.94)", color: ink, boxShadow: "0 2px 8px rgba(32,60,48,.08)" },
  mapCaption: { position: "absolute", left: 10, bottom: 10, borderRadius: 9, background: "rgba(255,253,248,.94)", display: "flex", alignItems: "center", gap: 6, padding: "7px 9px", color: "#667367", fontSize: 9 },
  locDot: { width: 6, height: 6, borderRadius: "50%", background: green },
  next: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 9, padding: "17px 20px 15px", flexShrink: 0 },
  nextCopy: { display: "flex", flexDirection: "column", gap: 3, minWidth: 0 },
  nextKicker: { fontSize: 8, letterSpacing: 1.45, fontWeight: 750, color: "#78867B" },
  nextTitle: { fontSize: 16, fontWeight: 650, letterSpacing: -.35, whiteSpace: "nowrap" },
  nextHint: { color: "#737E74", fontSize: 10, whiteSpace: "nowrap" },
  cta: { height: 46, border: 0, borderRadius: 14, padding: "0 15px", display: "flex", alignItems: "center", gap: 10, color: "#19351F", background: green, fontSize: 12, fontWeight: 700, flexShrink: 0, boxShadow: "0 4px 10px rgba(61,204,68,.15)" },
  nearby: { margin: "20px 20px 0", display: "flex", flexDirection: "column", gap: 10, flexShrink: 0 },
  nearbyHeading: { display: "flex", flexDirection: "column", gap: 4 },
  nearbyTitle: { margin: 0, fontSize: 20, lineHeight: 1.15, letterSpacing: -.55, fontWeight: 650 },
  placeCard: { minHeight: 96, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 11, padding: "12px", background: "#FFFDF8", border: "1px solid #E2E5DA", borderRadius: 16 },
  placeIcon: { width: 40, height: 40, borderRadius: 13, display: "grid", placeItems: "center", color: "#245A35", background: "#EAF2E5", flexShrink: 0 },
  placeCopy: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 },
  placeName: { fontSize: 13, lineHeight: 1.1, fontWeight: 700, letterSpacing: -.15 },
  placeMeta: { display: "flex", alignItems: "center", gap: 6, color: "#778177", fontSize: 9, whiteSpace: "nowrap" },
  placeMetaDot: { width: 3, height: 3, borderRadius: "50%", background: "#A4AA9F" },
  placeCaption: { color: "#7A857B", fontSize: 9, lineHeight: 1.25 },
  placeLink: { border: 0, background: "transparent", color: "#245A35", display: "flex", alignItems: "center", gap: 4, padding: "8px 0 8px 5px", fontSize: 10, fontWeight: 700, whiteSpace: "nowrap" },
  nav: { marginTop: "auto", height: 70, padding: "8px 12px max(8px, env(safe-area-inset-bottom))", display: "flex", justifyContent: "space-around", alignItems: "center", borderTop: "1px solid #E6E4DA", background: "rgba(253,252,248,.97)", flexShrink: 0 },
  navItem: { border: 0, background: "transparent", width: 78, display: "flex", flexDirection: "column", gap: 4, alignItems: "center", fontSize: 9 },
  navIcon: { height: 23, display: "grid", placeItems: "center" },
  scrim: { position: "absolute", inset: 0, background: "rgba(24,40,30,.27)", display: "flex", alignItems: "flex-end", zIndex: 3 },
  sheet: { width: "100%", borderRadius: "23px 23px 0 0", background: "#FDFCFA", padding: "10px 22px 24px", boxSizing: "border-box", boxShadow: "0 -12px 35px rgba(28,45,32,.12)" },
  sheetHandle: { width: 35, height: 4, background: "#D9DDD3", borderRadius: 4, margin: "0 auto 19px" },
  sheetHeading: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  sheetTitle: { fontSize: 23, lineHeight: 1.15, letterSpacing: -.8, margin: "5px 0 0", fontWeight: 650 },
  close: { width: 34, height: 34, border: "1px solid #E5E6DF", background: "transparent", borderRadius: "50%", display: "grid", placeItems: "center", color: ink },
  choice: { height: 62, width: "100%", display: "flex", alignItems: "center", gap: 12, border: "0", borderTop: "1px solid #E8E9E2", background: "transparent", textAlign: "left", color: ink },
  choiceGlyph: { width: 35, height: 35, borderRadius: 12, background: "#EAF2E5", display: "grid", placeItems: "center", color: "#245A35" },
  choiceText: { display: "flex", flexDirection: "column", flex: 1, gap: 3 },
  sheetFoot: { textAlign: "center", color: "#839084", fontSize: 10, margin: "12px 0 2px" },
  placeDialog: { width: "100%", boxSizing: "border-box", background: "#FDFCFA", borderRadius: "23px 23px 0 0", padding: "25px 24px 30px", display: "flex", flexDirection: "column", alignItems: "flex-start", color: ink },
  placeDialogIcon: { width: 48, height: 48, borderRadius: 16, display: "grid", placeItems: "center", color: "#245A35", background: "#EAF2E5", margin: "0 0 17px" },
  placeDescription: { color: "#68766B", fontSize: 13, lineHeight: 1.55, margin: "9px 0 21px", maxWidth: 290 },
  placeDone: { height: 44, alignSelf: "stretch", border: 0, borderRadius: 13, background: green, color: "#19351F", fontSize: 12, fontWeight: 700 },
};
