import { useState } from "react";
import { ArrowUpRight, ChevronDown, Compass, Eye, EyeOff, Home, Maximize2, Users, X, CalendarDays, Sparkles, UsersRound, MapPin } from "lucide-react";

export function MapActionIntegrated() {
  const [visible, setVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [selected, setSelected] = useState("");

  const nav = [
    { label: "Home", icon: Home, active: true },
    { label: "Connections", icon: Users, active: false },
    { label: "Events", icon: CalendarDays, active: false },
    { label: "Profile", icon: Compass, active: false },
  ];
  const options = [
    { title: "Plan", desc: "Something just for your people", icon: CalendarDays },
    { title: "Hangout", desc: "Open to the nearby community", icon: UsersRound },
    { title: "Event", desc: "Bring everyone together", icon: Sparkles },
  ];

  return (
    <main style={s.screen}>
      <header style={s.header}>
        <div style={s.brand}>
          <img src="/__mockup/images/met-icon.png" alt="Met" style={s.logo} />
          <span style={s.wordmark}>met</span>
        </div>
        <button onClick={() => setVisible(!visible)} aria-label={visible ? "Turn visibility off" : "Turn visibility on"} style={s.visibility}>
          <span style={{ ...s.liveDot, background: visible ? "#58A947" : "#9B9D91" }} />
          <span>{visible ? "Visible" : "Hidden"}</span>
          {visible ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>
      </header>

      <section style={s.intro}>
        <div>
          <div style={s.eyebrow}>AROUND YOU <span style={s.eyebrowLine} /></div>
          <h1 style={s.title}>A little closer.</h1>
        </div>
        <div style={s.countBlock}>
          <div style={s.count}>{visible ? "2" : "—"}</div>
          <div style={s.countLabel}>{visible ? "people within 50 m" : "discovery paused"}</div>
        </div>
      </section>

      <section style={{ ...s.mapWrap, height: expanded ? "min(1050px, 78vh)" : "clamp(520px, 70vh, 970px)" }}>
        <svg viewBox="0 0 390 430" preserveAspectRatio="none" style={s.mapSvg} aria-label="Map showing nearby streets, a park, and two people nearby">
          <rect width="390" height="430" fill="#E9EADF" />
          <path d="M0 35 L130 0 L218 0 L190 84 L0 118Z" fill="#E1E8D7" />
          <path d="M257 0 L390 0 L390 134 L315 118 L268 76Z" fill="#E4E9DA" />
          <path d="M230 258 L390 226 L390 430 L174 430 L185 340Z" fill="#DCE8D0" />
          <path d="M0 294 L110 270 L168 334 L155 430 L0 430Z" fill="#E1E8D7" />
          <path d="M-20 184 C56 151 85 177 140 145 S240 110 420 156" fill="none" stroke="#D3D7CA" strokeWidth="25" />
          <path d="M-20 184 C56 151 85 177 140 145 S240 110 420 156" fill="none" stroke="#F8F7F0" strokeWidth="20" />
          <path d="M206 -20 C193 75 222 108 206 165 S197 280 217 450" fill="none" stroke="#D3D7CA" strokeWidth="21" />
          <path d="M206 -20 C193 75 222 108 206 165 S197 280 217 450" fill="none" stroke="#FAF9F4" strokeWidth="16" />
          <path d="M-20 344 C63 316 100 324 165 349" fill="none" stroke="#D3D7CA" strokeWidth="16" />
          <path d="M-20 344 C63 316 100 324 165 349" fill="none" stroke="#F9F8F2" strokeWidth="11" />
          <path d="M291 -20 C274 43 289 86 315 116 S358 184 420 201" fill="none" stroke="#D3D7CA" strokeWidth="15" />
          <path d="M291 -20 C274 43 289 86 315 116 S358 184 420 201" fill="none" stroke="#F9F8F2" strokeWidth="10" />
          <g fill="#D6D9CD">
            <path d="M29 235h45v25H29zM80 224h36v31H80zM16 273h37v20H16zM100 276h36v22h-36z" />
            <path d="M253 204h39v26h-39zM302 214h34v26h-34zM250 246h33v20h-33zM338 251h36v27h-36z" />
            <path d="M40 77h33v22H40zM86 66h43v27H86zM251 47h28v24h-28zM328 65h35v23h-35z" />
          </g>
          <text x="374" y="317" textAnchor="end" fill="#718268" fontSize="10" letterSpacing="1.15" fontFamily="system-ui" transform="translate(0 174) scale(1 .45)">RIVERSIDE GARDENS</text>
          <text x="72" y="211" textAnchor="middle" fill="#8A8D80" fontSize="9" letterSpacing="1.1" fontFamily="system-ui" transform="translate(0 116) scale(1 .45)">ASH STREET</text>
          <text x="224" y="189" fill="#8A8D80" fontSize="9" letterSpacing="1.2" fontFamily="system-ui" transform="translate(0 104) scale(1 .45) rotate(87 224 189)">WILLOW AVENUE</text>
          <text x="370" y="140" textAnchor="end" fill="#8A8D80" fontSize="8" letterSpacing=".8" fontFamily="system-ui" transform="translate(0 77) scale(1 .45)">MARKET ST</text>
          <circle cx="129" cy="177" r="28" fill="#82B66B" opacity=".12" />
          <circle cx="129" cy="177" r="5" fill="#398449" stroke="#F8F7F0" strokeWidth="2" />
          <circle cx="268" cy="284" r="27" fill="#82B66B" opacity=".12" />
          <circle cx="268" cy="284" r="5" fill="#398449" stroke="#F8F7F0" strokeWidth="2" />
          <g transform="translate(0 27) scale(1 .45)">
            <rect x="17" y="18" width="92" height="31" rx="15.5" fill="#FFFDF8" opacity=".96" />
            <circle cx="34" cy="33.5" r="4" fill="#5DA34C" />
            <text x="45" y="37" fill="#294936" fontSize="11" fontWeight="600" fontFamily="system-ui">You’re here</text>
          </g>
          {!visible && <rect width="390" height="430" fill="#F7F5EF" opacity=".48" />}
        </svg>
        <button style={s.expandButton} onClick={() => setExpanded(!expanded)} aria-label={expanded ? "Collapse map" : "Expand map"}>
          {expanded ? <X size={17} /> : <Maximize2 size={16} />}
        </button>
        <div style={s.mapScale}><span style={s.scaleLine} />50 m</div>

        <button onClick={() => setChooser(true)} style={s.actionCard} aria-label="Make a plan, hangout, or event">
          <div style={s.actionIcon}><Sparkles size={18} /></div>
          <div style={s.actionCopy}>
            <span style={s.actionOverline}>{selected ? "READY WHEN YOU ARE" : "NOTHING PLANNED YET"}</span>
            <strong style={s.actionTitle}>{selected ? `Start a ${selected}` : "Make a little moment"}</strong>
          </div>
          <span style={s.actionArrow}><ArrowUpRight size={19} /></span>
        </button>
      </section>

      <div style={s.privacyLine}>
        <span style={s.shield}>✓</span>
        <span>{visible ? "Your exact location stays private" : "You’re not visible to people nearby"}</span>
        <button onClick={() => setVisible(!visible)} style={s.privacyToggle}>{visible ? "Manage" : "Turn on"}</button>
      </div>

      <section style={s.placeSection}>
        <div style={s.placeHeading}>
          <div>
            <span style={s.placeEyebrow}>A LITTLE NEARER</span>
            <h2 style={s.placeTitle}>A place worth a stop</h2>
          </div>
          <button onClick={() => setExpanded(true)} style={s.exploreLink}>Explore places <ArrowUpRight size={14} /></button>
        </div>
        <div style={s.placeCard}>
          <div style={s.placeMark}><MapPin size={18} /></div>
          <div style={s.placeCopy}>
            <strong style={s.placeName}>Morrow House</strong>
            <span style={s.placeKind}>Coffee &amp; neighborhood tables</span>
          </div>
          <span style={s.placeDistance}>180 m</span>
        </div>
      </section>

      <footer style={s.bottomNav}>
        {nav.map(({ label, icon: Icon, active }) => (
          <button key={label} style={s.navItem} onClick={() => {}} aria-label={label}>
            <span style={{ ...s.navIcon, color: active ? "#28543A" : "#8E9388" }}><Icon size={20} strokeWidth={active ? 2.2 : 1.7} /></span>
            <span style={{ ...s.navLabel, color: active ? "#28543A" : "#8E9388", fontWeight: active ? 650 : 500 }}>{label}</span>
            {active && <span style={s.navActive} />}
          </button>
        ))}
      </footer>

      {chooser && (
        <div style={s.scrim} onClick={() => setChooser(false)}>
          <section style={s.sheet} onClick={(e) => e.stopPropagation()} aria-label="Choose what to create">
            <div style={s.sheetHandle} />
            <div style={s.sheetHeader}>
              <div><span style={s.sheetEyebrow}>A GOOD PLACE TO START</span><h2 style={s.sheetTitle}>What are you thinking?</h2></div>
              <button onClick={() => setChooser(false)} style={s.closeButton} aria-label="Close chooser"><X size={18} /></button>
            </div>
            <p style={s.sheetDesc}>Pick a way to bring people together.</p>
            <div style={s.options}>
              {options.map(({ title, desc, icon: Icon }) => (
                <button key={title} style={s.option} onClick={() => { setSelected(title); setChooser(false); }}>
                  <span style={s.optionIcon}><Icon size={19} /></span>
                  <span style={s.optionCopy}><strong>{title}</strong><small>{desc}</small></span>
                  <ChevronDown size={16} style={{ transform: "rotate(-90deg)", color: "#8D9488" }} />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

const s: Record<string, React.CSSProperties> = {
  screen: { width: "100vw", maxWidth: "none", height: "auto", minHeight: "100dvh", margin: 0, paddingBottom: "env(safe-area-inset-bottom)", background: "#F7F5EF", color: "#203C30", fontFamily: "'Avenir Next', Avenir, ui-sans-serif, system-ui, sans-serif", position: "relative", overflow: "visible", display: "flex", flexDirection: "column", boxSizing: "border-box" },
  header: { height: 64, padding: "max(env(safe-area-inset-top), 12px) 22px 0", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 },
  brand: { display: "flex", alignItems: "center", gap: 8 },
  logo: { width: 29, height: 29, borderRadius: 9, objectFit: "cover" },
  wordmark: { fontSize: 24, lineHeight: "28px", fontWeight: 750, letterSpacing: -1.6 },
  visibility: { border: "1px solid #DBE1D6", borderRadius: 20, padding: "8px 12px", display: "flex", alignItems: "center", gap: 7, background: "#FFFDF8", color: "#385542", fontSize: 12, fontWeight: 650, cursor: "pointer" },
  liveDot: { width: 7, height: 7, borderRadius: 8 },
  intro: { padding: "19px 23px 17px", display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexShrink: 0 },
  eyebrow: { display: "flex", alignItems: "center", gap: 9, fontSize: 9, fontWeight: 750, letterSpacing: 1.55, color: "#758477" },
  eyebrowLine: { height: 1, width: 24, background: "#B8C7AE" },
  title: { fontSize: 27, letterSpacing: -1.1, lineHeight: "32px", fontWeight: 650, margin: "5px 0 0", color: "#203C30" },
  countBlock: { textAlign: "right", paddingBottom: 1 },
  count: { fontSize: 25, fontWeight: 650, letterSpacing: -1.1, lineHeight: "26px" },
  countLabel: { color: "#758477", fontSize: 10, marginTop: 3, fontWeight: 550 },
  mapWrap: { position: "relative", margin: "0 14px", borderRadius: 21, overflow: "hidden", boxShadow: "0 8px 22px rgba(48,66,47,.10)", transition: "height 220ms ease", flex: "0 0 auto", minHeight: 350 },
  mapSvg: { position: "absolute", width: "100%", height: "100%", inset: 0 },
  expandButton: { position: "absolute", right: 12, top: 12, width: 38, height: 38, display: "grid", placeItems: "center", border: "1px solid rgba(223,225,214,.9)", borderRadius: 12, background: "rgba(255,253,248,.96)", color: "#385542", cursor: "pointer", boxShadow: "0 2px 8px rgba(34,54,38,.08)" },
  mapScale: { position: "absolute", left: 15, bottom: 98, borderRadius: 8, padding: "6px 8px", background: "rgba(255,253,248,.88)", color: "#69776C", fontSize: 9, display: "flex", alignItems: "center", gap: 6 },
  scaleLine: { width: 15, height: 5, borderBottom: "1px solid #738074", borderLeft: "1px solid #738074", borderRight: "1px solid #738074" },
  actionCard: { position: "absolute", bottom: 12, left: 12, right: 12, minHeight: 72, borderRadius: 16, background: "#FFFDF8", border: "1px solid rgba(223,225,214,.95)", boxShadow: "0 6px 18px rgba(32,60,48,.14)", padding: "11px 13px", display: "flex", alignItems: "center", gap: 12, textAlign: "left", color: "#203C30", cursor: "pointer" },
  actionIcon: { width: 40, height: 40, display: "grid", placeItems: "center", borderRadius: 13, background: "#EAF2E4", color: "#477B48", flexShrink: 0 },
  actionCopy: { display: "flex", flexDirection: "column", gap: 3, flex: 1 },
  actionOverline: { fontSize: 8, fontWeight: 750, letterSpacing: 1.15, color: "#879181" },
  actionTitle: { fontSize: 14, fontWeight: 680, letterSpacing: -.2, color: "#244632" },
  actionArrow: { width: 32, height: 32, borderRadius: 11, background: "#3DCC44", color: "#19351F", display: "grid", placeItems: "center" },
  privacyLine: { minHeight: 48, margin: "0 23px", display: "flex", alignItems: "center", gap: 7, fontSize: 10, color: "#718074", flexShrink: 0 },
  shield: { width: 15, height: 15, display: "grid", placeItems: "center", borderRadius: 8, background: "#E8F0E3", color: "#4A8551", fontSize: 10, fontWeight: 800 },
  privacyToggle: { marginLeft: "auto", padding: "8px 0 8px 12px", border: 0, background: "transparent", color: "#437A49", fontSize: 10, fontWeight: 700, cursor: "pointer" },
  placeSection: { margin: "12px 22px 26px", paddingTop: 14, borderTop: "1px solid #E4E4DA", flexShrink: 0 },
  placeHeading: { display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10, marginBottom: 12 },
  placeEyebrow: { fontSize: 8, fontWeight: 750, letterSpacing: 1.25, color: "#7F8A7D" },
  placeTitle: { margin: "4px 0 0", fontSize: 16, lineHeight: "20px", fontWeight: 650, letterSpacing: -.3, color: "#294633" },
  exploreLink: { border: 0, background: "transparent", padding: "6px 0 4px 6px", display: "flex", alignItems: "center", gap: 4, color: "#477B49", fontSize: 10, fontWeight: 700, whiteSpace: "nowrap", cursor: "pointer" },
  placeCard: { minHeight: 70, padding: "10px 12px", borderRadius: 15, background: "#FFFDF8", border: "1px solid #E4E5DB", display: "flex", alignItems: "center", gap: 11, boxSizing: "border-box" },
  placeMark: { width: 38, height: 38, borderRadius: 12, display: "grid", placeItems: "center", flexShrink: 0, background: "#EAF2E4", color: "#4B8050" },
  placeCopy: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 },
  placeName: { fontSize: 12, fontWeight: 680, color: "#294633" },
  placeKind: { fontSize: 9, color: "#7A8679" },
  placeDistance: { borderRadius: 10, padding: "6px 8px", background: "#F0F1E9", color: "#607261", fontSize: 9, fontWeight: 650 },
  bottomNav: { marginTop: "auto", position: "sticky", bottom: 0, height: "calc(72px + env(safe-area-inset-bottom))", padding: "5px 14px env(safe-area-inset-bottom)", borderTop: "1px solid #E7E5DC", background: "rgba(251,250,245,.97)", display: "flex", justifyContent: "space-around", alignItems: "center", flexShrink: 0, zIndex: 2, backdropFilter: "blur(10px)" },
  navItem: { position: "relative", border: 0, background: "transparent", width: 76, height: 56, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, cursor: "pointer" },
  navIcon: { height: 22, display: "grid", placeItems: "center" },
  navLabel: { fontSize: 9, letterSpacing: .1 },
  navActive: { position: "absolute", bottom: -3, height: 3, width: 18, borderRadius: 3, background: "#67AC53" },
  scrim: { position: "absolute", inset: 0, background: "rgba(24,39,29,.28)", display: "flex", alignItems: "flex-end", zIndex: 5 },
  sheet: { width: "100%", background: "#FBFAF5", borderRadius: "24px 24px 0 0", padding: "10px 22px max(26px, env(safe-area-inset-bottom))", boxSizing: "border-box", boxShadow: "0 -12px 40px rgba(28,47,34,.14)" },
  sheetHandle: { width: 35, height: 4, borderRadius: 4, background: "#D7D9CF", margin: "0 auto 20px" },
  sheetHeader: { display: "flex", alignItems: "flex-start", justifyContent: "space-between" },
  sheetEyebrow: { fontSize: 9, fontWeight: 750, letterSpacing: 1.3, color: "#7B887B" },
  sheetTitle: { margin: "5px 0 0", fontSize: 22, letterSpacing: -.75, fontWeight: 650, color: "#203C30" },
  closeButton: { border: 0, borderRadius: 20, width: 34, height: 34, display: "grid", placeItems: "center", background: "#F0EFE8", color: "#516554", cursor: "pointer" },
  sheetDesc: { fontSize: 12, color: "#778377", margin: "7px 0 16px" },
  options: { display: "flex", flexDirection: "column", gap: 8 },
  option: { display: "flex", alignItems: "center", gap: 12, padding: "12px", border: "1px solid #E5E6DC", borderRadius: 14, background: "#FFFDF8", textAlign: "left", cursor: "pointer", color: "#294733" },
  optionIcon: { width: 38, height: 38, borderRadius: 12, background: "#EAF2E4", color: "#4C8050", display: "grid", placeItems: "center" },
  optionCopy: { flex: 1, display: "flex", flexDirection: "column", gap: 3 },
};
