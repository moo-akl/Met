import { useEffect, useState } from "react";
import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown,
  Compass, MapPin, Menu, MessageCircle, ShieldCheck, X,
} from "lucide-react";
import "./_group.css";
import "./MetLandingRedesign.css";

const APPLE = "https://apps.apple.com/us/app/met-plans-hangouts-events/id6764364926";
const GOOGLE = "https://play.google.com/store/apps/details?id=app.met.founders";
const shots = {
  home: "/__mockup/images/met-home-2026.png",
  events: "/__mockup/images/met-venue-2026.png",
  checkin: "/__mockup/images/met-checkin-2026.png",
  encounters: "/__mockup/images/met-encounters-2026.png",
  reveal: "/__mockup/images/met-reveal-2026.png",
  profile: "/__mockup/images/met-profile-2026.png",
};

const StoreLinks = ({ dark = false }: { dark?: boolean }) => (
  <div className="met-store-links">
    <a className={`met-store ${dark ? "met-store-dark" : ""}`} href={APPLE} target="_blank" rel="noreferrer">
      <span className="met-store-symbol">A</span>
      <span><small>Download on the</small><b>App Store</b></span>
      <ArrowUpRight size={16} />
    </a>
    <a className={`met-store ${dark ? "met-store-dark" : ""}`} href={GOOGLE} target="_blank" rel="noreferrer">
      <span className="met-store-symbol met-play-symbol">G</span>
      <span><small>Get it on</small><b>Google Play</b></span>
      <ArrowUpRight size={16} />
    </a>
  </div>
);

function Shot({ src, alt, className = "", label }: { src: string; alt: string; className?: string; label: string }) {
  return <figure className={`met-shot ${className}`}>
    <div className="met-shot-frame"><img src={src} alt={alt} /></div>
    <figcaption>{label}<span>Illustrative screen · sample data</span></figcaption>
  </figure>;
}

export function MetLandingRedesign() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [faq, setFaq] = useState<number | null>(0);
  const [isCompact, setIsCompact] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 620px)").matches);
  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 620px)");
    const update = () => setIsCompact(viewport.matches);
    update();
    viewport.addEventListener("change", update);
    return () => viewport.removeEventListener("change", update);
  }, []);
  const nav = [{ label: "How it works", href: "#how" }, { label: "Ways to meet", href: "#ways" }, { label: "For venues", href: "#venues" }];
  const questions = [
    ["Is Met a dating app?", "Met is a social app for finding plans, hangouts, events, places and people who share your interests. You decide what kind of connection you are looking for."],
    ["How do encounter reveals work?", "Nearby encounters are private by default. Identity and social details are revealed only when both people agree to share."],
    ["What can venues do on Met?", "Venues can offer check-ins and rewards, share events and announcements, and give visitors a Guestbook for notes."],
    ["Where can I get the app?", "Met is available on the App Store and Google Play. Use the links above to visit the store for your device."],
  ];
  return <div className="met-new">
    <style>{`
      .met-new{--pine:#153f32;--deep:#0d3026;--cream:#f5f0e3;--paper:#fffdf7;--acid:#d7ff72;--tomato:#f06c4c;--sage:#b8cdb1;--ink:#173a30;--muted:#63776b;--line:#d8ddce;color:var(--ink);background:var(--cream);font-family:'DM Sans',sans-serif;overflow:hidden;width:100%;min-height:100dvh}
      .met-new *{box-sizing:border-box}.met-new a{color:inherit;text-decoration:none}.met-new button{font:inherit}.met-new :focus-visible{outline:3px solid var(--tomato);outline-offset:3px}
      .met-wrap{width:min(1200px,calc(100% - 48px));margin:auto}.met-kicker{display:flex;align-items:center;gap:10px;font:700 10px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.16em;color:var(--muted)}.met-kicker:before{content:'';width:22px;height:2px;background:var(--tomato)}
      .met-header{height:76px;display:flex;align-items:center;justify-content:space-between;padding:0 max(24px,calc((100vw - 1200px)/2));background:var(--cream);position:sticky;top:0;z-index:20;border-bottom:1px solid rgba(21,63,50,.12)}
      .met-brand{display:flex;align-items:center;gap:9px;font-size:23px;font-weight:900;letter-spacing:-.08em}.met-mark{width:32px;height:32px;background:var(--pine);color:var(--acid);border-radius:11px;display:grid;place-items:center;font-size:17px;letter-spacing:-.1em}
      .met-nav{display:flex;align-items:center;gap:34px;font-size:13px;font-weight:700;color:#4f685b}.met-nav a:hover{color:var(--tomato)}.met-head-cta{background:var(--pine);color:var(--cream)!important;padding:12px 18px;border-radius:99px}.met-menu{display:none}
      .met-hero{background:var(--pine);color:var(--cream);position:relative;isolation:isolate}.met-hero:before{content:'';position:absolute;inset:0;z-index:-1;opacity:.18;background-image:radial-gradient(rgba(245,240,227,.34) .65px,transparent .65px);background-size:8px 8px}
      .met-hero-grid{min-height:660px;display:grid;grid-template-columns:1fr 1fr;gap:30px;align-items:center;padding-top:70px;padding-bottom:76px}.met-hero-copy{max-width:590px}.met-hero .met-kicker{color:var(--acid)}.met-hero h1{font-size:clamp(58px,8vw,108px);line-height:.88;letter-spacing:-.09em;margin:25px 0 24px;font-weight:900}.met-hero h1 em{font-family:'Instrument Serif',serif;color:var(--acid);font-weight:400;letter-spacing:-.055em}.met-hero-copy>p{max-width:460px;font-size:18px;line-height:1.55;color:#d3ddca}.met-actions{margin-top:30px}.met-hero-foot{display:flex;gap:18px;align-items:center;margin-top:22px;font:10px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.07em;color:#c0d0bc}.met-hero-foot span{display:flex;align-items:center;gap:7px}.met-hero-foot svg{color:var(--acid)}
      .met-stage{height:500px;position:relative}.met-stage:before{content:'';position:absolute;width:390px;height:390px;border:1px solid rgba(215,255,114,.34);border-radius:50%;left:12%;top:8%}.met-stage:after{content:'';position:absolute;width:285px;height:285px;border:1px solid rgba(215,255,114,.22);border-radius:50%;left:23%;top:19%}.met-hero-phone{position:absolute;z-index:2;left:29%;top:2%;width:228px;transform:rotate(5deg);filter:drop-shadow(0 25px 30px rgba(0,0,0,.3));background:#fcfaf3;padding:7px;border-radius:27px}.met-hero-phone img{display:block;width:100%;height:430px;object-fit:cover;object-position:top;border-radius:21px}.met-float-card{position:absolute;z-index:4;background:var(--paper);color:var(--ink);box-shadow:0 18px 35px #061d1780;border-radius:15px;padding:14px 16px}.met-float-card b{display:block;font-size:14px}.met-float-card small{font:9px 'Space Mono',monospace;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}.met-float-a{left:0;top:23%;transform:rotate(-5deg)}.met-float-b{right:0;bottom:15%;transform:rotate(4deg)}.met-float-b svg{color:var(--tomato);vertical-align:middle;margin-right:5px}.met-stamp{position:absolute;z-index:3;right:4%;top:9%;width:90px;height:90px;border-radius:50%;background:var(--tomato);color:#fff7e7;display:grid;place-items:center;text-align:center;font:700 10px 'Space Mono',monospace;text-transform:uppercase;transform:rotate(9deg);line-height:1.4}
      .met-ribbon{background:var(--acid);color:var(--pine);overflow:hidden;padding:13px 0;font:700 11px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.13em;white-space:nowrap}.met-ribbon-track{display:flex;justify-content:space-around;gap:40px}
      .met-origin{padding:115px 0 108px;background:var(--cream)}.met-origin-grid{display:grid;grid-template-columns:.8fr 1.2fr;gap:90px;align-items:start}.met-origin h2,.met-heading{font-size:clamp(42px,6vw,74px);line-height:.95;letter-spacing:-.075em;margin:20px 0;font-weight:900}.met-origin h2 em,.met-heading em{font-family:'Instrument Serif',serif;color:var(--tomato);font-weight:400}.met-origin-copy{border-left:1px solid #aebcaa;padding:7px 0 0 34px;max-width:600px}.met-origin-copy p{font-size:18px;line-height:1.7;color:#50685a;margin:0 0 19px}.met-origin-note{font:10px 'Space Mono',monospace;color:#718474;text-transform:uppercase;letter-spacing:.1em;margin-top:32px}
      .met-how{background:#e6eadb;padding:100px 0}.met-how-top{display:flex;justify-content:space-between;gap:40px;align-items:end}.met-how-top .met-heading{max-width:620px;margin-bottom:0}.met-how-top p{max-width:340px;color:var(--muted);line-height:1.65;margin-bottom:5px}.met-path{display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-top:60px;position:relative}.met-path-card{min-height:290px;padding:26px;border:1px solid #cdd6c7;border-radius:5px 38px 5px 38px;background:var(--paper);position:relative}.met-path-card:nth-child(2){margin-top:37px;background:var(--pine);color:var(--cream);border-color:var(--pine)}.met-path-card:nth-child(3){margin-top:74px;background:#f8d9c7;border-color:#edc1aa}.met-path-num{font:italic 40px 'Instrument Serif',serif;color:var(--tomato)}.met-path-icon{position:absolute;right:23px;top:25px;background:var(--acid);width:45px;height:45px;border-radius:50%;display:grid;place-items:center;color:var(--pine)}.met-path-card h3{font-size:25px;letter-spacing:-.05em;margin:57px 0 9px}.met-path-card p{font-size:14px;line-height:1.6;color:var(--muted);max-width:280px}.met-path-card:nth-child(2) p{color:#c9d6c4}
      .met-ways{padding:112px 0;background:var(--paper)}.met-ways-intro{display:flex;align-items:end;justify-content:space-between;gap:30px}.met-ways-intro p{max-width:370px;line-height:1.65;color:var(--muted)}.met-way-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-top:45px}.met-way{padding:26px 25px 27px;border-top:1px solid var(--line);min-height:180px}.met-way:nth-child(1){background:var(--acid)}.met-way:nth-child(2){background:#f7dbcc}.met-way:nth-child(3){background:#e6eadb}.met-way small{font:10px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.13em}.met-way h3{font-size:26px;letter-spacing:-.06em;margin:24px 0 8px}.met-way p{margin:0;color:#566b5e;font-size:14px;line-height:1.55}
      .met-place{background:var(--tomato);padding:100px 0;color:#fff7e9;position:relative}.met-place-grid{display:grid;grid-template-columns:1fr 1fr;gap:80px;align-items:center}.met-place .met-kicker{color:#fff1d9}.met-place h2{font-size:clamp(45px,6.4vw,78px);line-height:.9;letter-spacing:-.08em;margin:18px 0 22px}.met-place h2 em{font-family:'Instrument Serif',serif;font-weight:400}.met-place-copy>p{font-size:16px;line-height:1.7;max-width:490px;color:#fff0dc}.met-place-list{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:27px}.met-place-list span{display:flex;align-items:center;gap:10px;border-top:1px solid #ffffff65;padding:13px 0;font-size:13px;font-weight:700}.met-place-list svg{color:var(--acid)}.met-place-photo{max-width:390px;justify-self:center;transform:rotate(2deg)}.met-place-photo .met-shot-frame{border:8px solid var(--cream);box-shadow:0 22px 50px #7130194d}.met-place-photo img{height:520px;object-fit:cover;object-position:top}.met-place-photo figcaption{color:#fff2db}.met-place-photo figcaption span{color:#ffe0c8}
      .met-consent{padding:105px 0;background:var(--deep);color:var(--cream)}.met-consent-grid{display:grid;grid-template-columns:.95fr 1.05fr;gap:80px;align-items:center}.met-consent h2{font-size:clamp(44px,6vw,72px);letter-spacing:-.08em;line-height:.91;margin:18px 0}.met-consent h2 em{font-family:'Instrument Serif',serif;color:var(--acid);font-weight:400}.met-consent p{color:#c0d0bc;line-height:1.7;max-width:440px}.met-consent .met-kicker{color:var(--acid)}.met-consent-shot{max-width:360px;justify-self:center;position:relative}.met-consent-shot .met-shot-frame{border-color:#dce8d6}.met-consent-shot img{height:510px;object-fit:cover;object-position:top}.met-consent-shot:after{content:'BOTH PEOPLE AGREE';position:absolute;right:-34px;bottom:85px;background:var(--acid);color:var(--pine);padding:13px 15px;font:700 9px 'Space Mono',monospace;transform:rotate(-4deg)}
      .met-download{padding:110px 0 100px;background:var(--acid);text-align:center}.met-download .met-kicker{justify-content:center;color:var(--pine)}.met-download .met-kicker:before{background:var(--tomato)}.met-download h2{max-width:800px;margin:22px auto;font-size:clamp(50px,8vw,94px);line-height:.9;letter-spacing:-.09em}.met-download h2 em{font-family:'Instrument Serif',serif;font-weight:400;color:var(--tomato)}.met-download>div>p{max-width:470px;margin:20px auto 27px;color:#496151;line-height:1.65}.met-download .met-store-links{justify-content:center}.met-faq{background:var(--cream);padding:85px 0}.met-faq-grid{display:grid;grid-template-columns:.7fr 1.3fr;gap:85px}.met-faq h2{font-size:clamp(40px,5vw,60px);letter-spacing:-.075em;line-height:.93;margin:20px 0}.met-faq-row{border-top:1px solid #cdd5c8}.met-faq-row:last-child{border-bottom:1px solid #cdd5c8}.met-faq-row button{width:100%;border:0;background:none;text-align:left;display:flex;justify-content:space-between;align-items:center;padding:20px 0;color:var(--ink);font-weight:800;font-size:16px;cursor:pointer}.met-faq-row button svg{transition:transform .2s}.met-faq-row button[aria-expanded=true] svg{transform:rotate(180deg)}.met-faq-answer{padding:0 45px 20px 0;color:var(--muted);line-height:1.65;font-size:14px}
      .met-footer{background:var(--pine);color:#ecf0df;padding:36px 0}.met-footer-row{display:flex;justify-content:space-between;gap:24px;align-items:center}.met-footer-links{display:flex;gap:23px;font-size:12px;color:#c5d2c3}.met-footer-links a:hover{color:var(--acid)}.met-footer-note{font:9px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.12em;color:#a9bca9}
      .met-shot{margin:0}.met-shot-frame{overflow:hidden;background:#eceee5;border:6px solid var(--paper);border-radius:25px;box-shadow:0 16px 40px #193a2a29}.met-shot-frame img{display:block;width:100%;height:auto}.met-shot figcaption{font:9px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.08em;margin-top:12px}.met-shot figcaption span{display:block;font-size:8px;letter-spacing:.02em;text-transform:none;opacity:.72;margin-top:4px}
      .met-store-links{display:flex;gap:10px;flex-wrap:wrap}.met-store{display:flex;align-items:center;gap:10px;background:var(--paper);color:var(--ink);padding:11px 15px;border-radius:13px;min-width:174px;box-shadow:0 8px 20px #071e1730;transition:transform .2s}.met-store:hover{transform:translateY(-3px)}.met-store-symbol{height:30px;width:30px;display:grid;place-items:center;border-radius:9px;background:var(--pine);color:var(--acid);font-weight:900}.met-play-symbol{background:var(--tomato);color:#fff}.met-store small,.met-store b{display:block}.met-store small{font:8px 'Space Mono',monospace;text-transform:uppercase;color:#728174}.met-store b{font-size:13px}.met-store>svg{margin-left:auto;color:var(--tomato)}.met-store-dark{background:var(--cream)}
      @media(max-width:850px){.met-wrap{width:min(100% - 36px,650px)}.met-header{height:66px;padding:0 18px}.met-nav{gap:18px}.met-hero-grid{grid-template-columns:1fr;gap:5px;padding-top:54px}.met-hero-copy{max-width:600px}.met-stage{height:440px;max-width:520px;width:100%;margin:auto}.met-hero-phone{width:190px;left:31%}.met-hero-phone img{height:365px}.met-stage:before{width:330px;height:330px;left:15%}.met-stage:after{width:240px;height:240px;left:24%}.met-origin-grid,.met-place-grid,.met-consent-grid{grid-template-columns:1fr;gap:34px}.met-origin{padding:80px 0}.met-origin-grid{gap:24px}.met-origin-copy{margin-left:0}.met-how,.met-ways,.met-consent{padding:80px 0}.met-how-top,.met-ways-intro{align-items:start;flex-direction:column;gap:5px}.met-path{margin-top:38px}.met-path-card{padding:20px;min-height:275px}.met-path-card h3{font-size:22px}.met-place{padding:75px 0}.met-place-photo{width:min(360px,90%);order:2}.met-consent-shot{max-width:300px}.met-faq-grid{grid-template-columns:1fr;gap:20px}.met-faq{padding:70px 0}}
      @media(max-width:620px){.met-wrap{width:calc(100% - 36px)}.met-header{width:100%;padding:0 18px}.met-nav{display:none;position:absolute;top:65px;left:0;right:0;background:var(--cream);padding:14px 18px 20px;border-bottom:1px solid var(--line);flex-direction:column;align-items:stretch;gap:0}.met-nav.met-nav-open{display:flex}.met-nav a{padding:13px 4px;border-bottom:1px solid var(--line)}.met-nav .met-head-cta{text-align:center;margin-top:10px;border:0}.met-menu{display:grid!important;position:absolute;right:18px;top:13px;place-items:center;width:40px;height:40px;background:transparent;border:1px solid var(--line);border-radius:50%;color:var(--ink);z-index:2}.met-hero-grid{grid-template-columns:minmax(0,1fr);padding-top:48px;padding-bottom:30px}.met-hero-copy{width:100%;min-width:0}.met-hero-copy>p{display:block;width:calc(100vw - 36px);max-width:calc(100vw - 36px);min-width:0;font-size:15px;overflow-wrap:anywhere}.met-hero h1{font-size:clamp(56px,15vw,86px);margin-top:20px}.met-actions{width:100%}.met-actions .met-store-links{display:grid;width:calc(100vw - 36px);grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.met-store{min-width:0;padding:10px 9px;gap:7px}.met-store b{font-size:11px}.met-store small{font-size:7px}.met-store-symbol{width:27px;height:27px}.met-hero-foot{font-size:8px;gap:12px;flex-wrap:wrap}.met-stage{height:365px;min-width:0;width:100%}.met-hero-phone{width:158px;left:32%;top:3%}.met-hero-phone img{height:308px}.met-stage:before{width:260px;height:260px;left:11%;top:10%}.met-stage:after{width:190px;height:190px;left:22%;top:20%}.met-float-card{padding:10px 11px}.met-float-card b{font-size:11px}.met-float-card small{font-size:7px}.met-float-a{top:22%;left:-2%}.met-float-b{right:-1%;bottom:13%}.met-stamp{width:67px;height:67px;font-size:8px;right:2%;top:7%}.met-ribbon-track{justify-content:flex-start;width:max-content;animation:met-marquee 25s linear infinite}.met-ribbon-track span{padding:0 10px}.met-origin{padding:70px 0}.met-origin h2,.met-heading{font-size:clamp(43px,12vw,64px)}.met-origin-copy{padding-left:19px}.met-origin-copy p{font-size:16px}.met-how,.met-ways,.met-consent{padding:70px 0}.met-path{grid-template-columns:1fr;gap:10px;margin-top:30px}.met-path-card,.met-path-card:nth-child(2),.met-path-card:nth-child(3){margin:0;min-height:220px;border-radius:5px 30px 5px 30px}.met-path-card h3{margin-top:35px}.met-way-grid{grid-template-columns:1fr;gap:8px;margin-top:25px}.met-way{min-height:155px;padding:21px}.met-way h3{margin:17px 0 6px}.met-place-grid{gap:25px}.met-place h2{font-size:clamp(45px,13vw,68px)}.met-place-list{gap:5px}.met-place-list span{font-size:11px}.met-place-photo img{height:450px}.met-consent-grid{gap:30px}.met-consent-shot:after{right:-13px}.met-download{padding:75px 0}.met-download h2{font-size:clamp(50px,14vw,76px)}.met-download .met-store-links{display:grid;grid-template-columns:1fr;max-width:250px;margin:auto}.met-faq{padding:65px 0}.met-faq-grid{gap:10px}.met-footer-row{align-items:flex-start;flex-direction:column}.met-footer-links{gap:18px;flex-wrap:wrap}}
      @keyframes met-marquee{to{transform:translateX(-25%)}}@media(prefers-reduced-motion:reduce){.met-new *, .met-new *:before,.met-new *:after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
    `}</style>
    <header className="met-header">
      <a href="#top" className="met-brand" aria-label="Met home"><span className="met-mark">M</span>met</a>
      <nav id="met-mobile-navigation" className={`met-nav ${menuOpen ? "met-nav-open" : ""}`} aria-label="Main navigation">
        {nav.map(item => <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>)}
        <a className="met-head-cta" href="#download" onClick={() => setMenuOpen(false)}>Get Met <ArrowUpRight size={14} /></a>
      </nav>
      <button className="met-menu" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} aria-controls="met-mobile-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
    </header>
    <main id="top">
      <section className="met-hero">
        <div className="met-wrap met-hero-grid">
          <div className="met-hero-copy">
            <div className="met-kicker">A little more life, out there</div>
            <h1>Make room<br />for <em>the good</em><br />kind of plans.</h1>
            <p>Find your people in the places you love. Met brings plans, hangouts, events and nearby discovery into one more human way to meet.</p>
            <div className="met-actions"><StoreLinks dark /></div>
            <div className="met-hero-foot"><span><Compass size={14} /> Your city, in motion</span><span><ShieldCheck size={14} /> You choose what you share</span></div>
            <figure className="met-mobile-hero-shot" style={isCompact ? {
              display: "block",
              width: "min(56vw, 205px)",
              maxWidth: "calc(100% - 40px)",
              margin: "26px auto 6px",
              overflow: "hidden",
              border: "6px solid var(--cream)",
              borderRadius: 26,
              background: "var(--cream)",
              boxShadow: "0 22px 52px rgba(23,59,49,.3)",
              transform: "rotate(-3deg)",
            } : { display: "none" }}>
              <img src={shots.home} alt="Illustrative Met home screen with a social map and featured venues" style={{ display: "block", width: "100%", height: 320, objectFit: "cover", objectPosition: "top" }} />
              <figcaption>Met · your city, in motion</figcaption>
            </figure>
          </div>
          <div className="met-stage" aria-label="Illustrative Met app preview" style={isCompact ? { display: "none" } : undefined}>
            <div className="met-hero-phone"><img src={shots.home} alt="Illustrative Met home screen with a social map and featured places" /></div>
            <div className="met-float-card met-float-a"><small>Find your next stop</small><b>Somewhere worth staying.</b></div>
            <div className="met-float-card met-float-b"><small><MapPin size={12} /> Neighborhood note</small><b>There’s more to this place.</b></div>
            <div className="met-stamp">Out there<br />together</div>
          </div>
        </div>
      </section>
      <div className="met-ribbon"><div className="met-ribbon-track"><span>Plans with your people</span><span>•</span><span>New faces, familiar places</span><span>•</span><span>A city with a pulse</span><span>•</span><span>Plans with your people</span><span>•</span><span>New faces, familiar places</span></div></div>
      <section className="met-origin" id="how">
        <div className="met-wrap met-origin-grid">
          <div><div className="met-kicker">It started with a missed moment</div><h2>A good meeting<br />shouldn’t end<br />with <em>“oh well.”</em></h2></div>
          <div className="met-origin-copy">
            <p>Years ago, Met’s founder met someone who offered a wonderful opportunity. They had a real conversation, then went their separate ways—with no easy way to find each other again.</p>
            <p>That small, familiar frustration sparked a bigger question: what if the places and moments we share made it easier to keep a connection going?</p>
            <p>Met grew from that thought. Not a shortcut to knowing someone, but a thoughtful way to make more room for plans, shared interests and the people you cross paths with.</p>
            <div className="met-origin-note">A social app for real-world connection · Plans, Hangouts &amp; Events</div>
          </div>
        </div>
      </section>
      <section className="met-how">
        <div className="met-wrap">
          <div className="met-how-top"><div><div className="met-kicker">A simple way to get out there</div><h2 className="met-heading">The moment is yours.<br /><em>Make something of it.</em></h2></div><p>Start with what you like, find what’s happening around you, and let a good place bring people together.</p></div>
          <div className="met-path">
            <article className="met-path-card"><span className="met-path-num">01</span><span className="met-path-icon"><Compass size={20} /></span><h3>Look around</h3><p>Discover nearby venues and the communities that gather there. Find somewhere new, or revisit a favorite.</p></article>
            <article className="met-path-card"><span className="met-path-num">02</span><span className="met-path-icon"><CalendarDays size={20} /></span><h3>Find your kind of plan</h3><p>Browse Plans, Hangouts and Events—distinct ways to invite, join in and share time together.</p></article>
            <article className="met-path-card"><span className="met-path-num">03</span><span className="met-path-icon"><MessageCircle size={20} /></span><h3>Let hello happen</h3><p>Check in at a place, connect over a shared interest, and choose how much you want to share.</p></article>
          </div>
        </div>
      </section>
      <section className="met-ways" id="ways">
        <div className="met-wrap">
          <div className="met-ways-intro"><div><div className="met-kicker">Three ways to get together</div><h2 className="met-heading">Same city.<br /><em>Different plans.</em></h2></div><p>Every good day has its own shape. Make an invitation, keep it casual, or gather around an event already on the calendar.</p></div>
          <div className="met-way-grid">
            <article className="met-way"><small>Make it a plan</small><h3>Plans</h3><p>Invite your connections to a specific activity, time and place.</p></article>
            <article className="met-way"><small>Keep it open</small><h3>Hangouts</h3><p>Put out a relaxed invitation and welcome others to join in.</p></article>
            <article className="met-way"><small>Show up for it</small><h3>Events</h3><p>Discover what’s happening at venues and in your community.</p></article>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:22,alignItems:"center",marginTop:55}} className="met-mobile-stack">
            <Shot src={shots.events} alt="Illustrative Met venue page featuring event and gathering options" label="A place with something on" />
            <div style={{maxWidth:440}}><div className="met-kicker">Your calendar can get interesting</div><h3 style={{fontSize:"clamp(30px,4vw,48px)",lineHeight:.98,letterSpacing:"-.07em",margin:"18px 0"}}>A reason to go.<br /><em style={{fontFamily:"'Instrument Serif',serif",color:"var(--tomato)",fontWeight:400}}>People to go with.</em></h3><p style={{lineHeight:1.7,color:"var(--muted)"}}>Make it your own: meet a friend for a Plan, drop into a Hangout, or find an Event that pulls you out the door.</p><a href="#download" style={{fontWeight:800,fontSize:13,borderBottom:"1px solid var(--tomato)",paddingBottom:5,display:"inline-flex",gap:8,alignItems:"center"}}>Find your next thing <ArrowRight size={15} /></a></div>
          </div>
        </div>
      </section>
      <section className="met-place" id="venues">
        <div className="met-wrap met-place-grid">
          <div className="met-place-copy"><div className="met-kicker">For the places that bring us together</div><h2>Make your place<br />a little more<br /><em>part of the story.</em></h2><p>Met gives local venues a home in nearby discovery—and a few more ways to make a visit memorable.</p>
            <div className="met-place-list"><span><Check size={16} /> Guest check-ins</span><span><Check size={16} /> Visitor rewards</span><span><Check size={16} /> Events &amp; announcements</span><span><Check size={16} /> Guestbook notes</span></div>
            <div style={{display:"flex",gap:12,flexWrap:"wrap",marginTop:27}}><a href="/apply" style={{display:"inline-flex",alignItems:"center",gap:10,padding:"13px 18px",borderRadius:99,background:"var(--deep)",color:"var(--cream)",fontWeight:800,fontSize:13}}>Apply for your venue <ArrowUpRight size={15} /></a><a href="/venues" style={{display:"inline-flex",alignItems:"center",gap:8,padding:"13px 17px",borderRadius:99,border:"1px solid #fff4e1",fontWeight:800,fontSize:13}}>Learn about Met for venues <ArrowRight size={15} /></a></div>
            <p style={{fontSize:11,marginTop:13}}>Applications are reviewed before approval.</p>
          </div>
          <Shot src={shots.checkin} alt="Illustrative Met check-in screen showing a sample venue and rewards information" label="A check-in marks the visit" className="met-place-photo" />
        </div>
      </section>
      <section className="met-consent">
        <div className="met-wrap met-consent-grid">
          <div><div className="met-kicker">Good connections need good boundaries</div><h2>Cross paths.<br /><em>Choose the hello.</em></h2><p>Met can help you notice nearby encounters. But a passing moment stays private unless both people agree to reveal their identity and share social details.</p><p>Visibility is yours to control. Shared interests can start a conversation; mutual agreement decides what comes next.</p><a href="/privacy" style={{display:"inline-flex",alignItems:"center",gap:8,color:"var(--acid)",fontWeight:700,fontSize:13,marginTop:8}}>Read about privacy <ArrowUpRight size={15} /></a></div>
          <Shot src={shots.reveal} alt="Illustrative Met encounter screen showing a reveal request that requires both people to agree" label="Identity reveals are mutual" className="met-consent-shot" />
        </div>
      </section>
      <section className="met-download" id="download">
        <div className="met-wrap"><div className="met-kicker">Take the next step outside</div><h2>Your next good day<br />is <em>out there.</em></h2><p>Find Met on your app store. Then find a place, make a plan, and see where a shared interest takes you.</p><StoreLinks /><div style={{font:"9px 'Space Mono',monospace",textTransform:"uppercase",letterSpacing:".1em",marginTop:20,color:"#536d56"}}>Available on Google Play and the App Store</div></div>
      </section>
      <section className="met-faq">
        <div className="met-wrap met-faq-grid"><div><div className="met-kicker">A few good questions</div><h2>Before you<br /><em style={{fontFamily:"'Instrument Serif',serif",fontWeight:400,color:"var(--tomato)"}}>head out.</em></h2><p style={{color:"var(--muted)",lineHeight:1.65}}>The short version, with the important details intact.</p></div>
          <div>{questions.map(([question, answer], i) => <div className="met-faq-row" key={question}><button type="button" aria-expanded={faq === i} aria-controls={`met-answer-${i}`} onClick={() => setFaq(faq === i ? null : i)}>{question}<ChevronDown size={19} /></button>{faq === i && <div className="met-faq-answer" id={`met-answer-${i}`}>{answer}</div>}</div>)}</div>
        </div>
      </section>
    </main>
    <footer className="met-footer"><div className="met-wrap met-footer-row"><a href="#top" className="met-brand" aria-label="Met home"><span className="met-mark">M</span>met</a><div className="met-footer-links"><a href="#ways">Explore Met</a><a href="/venues">For venues</a><a href="/privacy">Privacy</a></div><div className="met-footer-note">Plans, Hangouts &amp; Events</div></div></footer>
    <style>{`@media(max-width:620px){.met-mobile-stack{grid-template-columns:1fr!important}.met-mobile-stack .met-shot{max-width:270px;margin:auto}.met-mobile-stack .met-shot-frame{max-height:350px}.met-mobile-stack .met-shot-frame img{height:350px;object-fit:cover;object-position:top}.met-new .met-stage{display:none!important}.met-new .met-mobile-hero-shot{display:block!important;position:relative!important;left:auto!important;width:200px!important;max-width:calc(100% - 40px)!important;margin:26px auto 4px!important;overflow:hidden!important;border:6px solid #f8f4e9!important;border-radius:26px!important;background:#f8f4e9!important;box-shadow:0 22px 52px rgba(23,59,49,.3)!important;transform:rotate(-3deg)!important}.met-new .met-mobile-hero-shot img{display:block!important;width:100%!important;height:320px!important;object-fit:cover!important;object-position:top!important}.met-new .met-mobile-hero-shot figcaption{padding:10px 6px 4px!important;color:rgba(23,59,49,.7)!important;font:8px "Space Mono",monospace!important;letter-spacing:.08em!important;text-align:center!important;text-transform:uppercase!important}}`}</style>
  </div>;
}
