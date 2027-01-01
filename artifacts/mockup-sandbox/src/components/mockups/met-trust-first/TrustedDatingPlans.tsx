import { useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  Heart,
  MapPin,
  Menu,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";

const APPLE =
  "https://apps.apple.com/us/app/met-plans-hangouts-events/id6764364926";
const GOOGLE = "https://play.google.com/store/apps/details?id=app.met.founders";
const images = {
  dating: "/__mockup/images/met-play-dating-trust.webp",
};

function StoreLink({ store }: { store: "apple" | "google" }) {
  const apple = store === "apple";
  return (
    <a
      className="tf-store"
      href={apple ? APPLE : GOOGLE}
      target="_blank"
      rel="noreferrer"
    >
      <span className={`tf-store-mark ${apple ? "" : "tf-play-mark"}`}>
        {apple ? "A" : "G"}
      </span>
      <span>
        <small>{apple ? "Download on the" : "Get it on"}</small>
        <b>{apple ? "App Store" : "Google Play"}</b>
      </span>
      <ArrowUpRight size={15} />
    </a>
  );
}

function Kicker({ children, inverse = false }: { children: ReactNode; inverse?: boolean }) {
  return <div className={`tf-kicker ${inverse ? "is-inverse" : ""}`}>{children}</div>;
}

function ImageCard({
  src,
  alt,
  label,
  className = "",
  children,
}: {
  src: string;
  alt: string;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <figure className={`tf-image-card ${className}`}>
      <div className="tf-image-window">
        <img src={src} alt={alt} />
      </div>
      {children}
      <figcaption>{label}<span>Illustrative app screen · sample data</span></figcaption>
    </figure>
  );
}

export function TrustedDatingPlans() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navItems = [
    ["Trust Score", "#trust"],
    ["Dating 18+", "#dating"],
    ["Plans & events", "#plans"],
  ];

  return (
    <div className="tf-page" id="top">
      <style>{`
        .tf-page {
          --pine:#173b31; --deep:#102e26; --green:#d8ff68; --cream:#f8f4e9;
          --paper:#fffdf7; --sage:#dce6d8; --muted:#5d7567; --line:#d6dfd2;
          --coral:#e8765d; --ink:#173b31;
          width:100%; min-height:100dvh; overflow:hidden; color:var(--ink);
          background:var(--cream); font-family:'DM Sans',sans-serif;
        }
        .tf-page *{box-sizing:border-box}
        .tf-page a{color:inherit;text-decoration:none}
        .tf-page button{font:inherit}
        .tf-page :focus-visible{outline:3px solid var(--coral);outline-offset:4px}
        .tf-wrap{width:min(1190px,calc(100% - 52px));margin:0 auto}
        .tf-header{height:74px;padding:0 max(26px,calc((100vw - 1190px)/2));display:flex;align-items:center;justify-content:space-between;position:sticky;top:0;z-index:30;background:rgba(248,244,233,.94);backdrop-filter:blur(16px);border-bottom:1px solid rgba(23,59,49,.12)}
        .tf-brand{display:flex;gap:10px;align-items:center;font-weight:900;font-size:23px;letter-spacing:-.075em}
        .tf-brand-mark{height:34px;width:34px;border-radius:12px;background:var(--pine);color:var(--green);display:grid;place-items:center;font-size:17px}
        .tf-nav{display:flex;align-items:center;gap:29px;color:#526d5d;font-size:12px;font-weight:800}
        .tf-nav a:not(.tf-nav-cta):hover{color:var(--coral)}
        .tf-nav-cta{padding:12px 18px;border-radius:99px;background:var(--pine);color:var(--cream)!important}
        .tf-menu{display:none;border:1px solid var(--line);color:var(--pine);background:transparent;width:41px;height:41px;border-radius:50%;place-items:center}
        .tf-hero{position:relative;background:var(--pine);color:var(--cream);isolation:isolate}
        .tf-hero:before{content:"";position:absolute;inset:0;z-index:-1;opacity:.18;background-image:radial-gradient(rgba(248,244,233,.4) .65px,transparent .65px);background-size:9px 9px}
        .tf-hero:after{content:"";position:absolute;width:520px;height:520px;border:1px solid rgba(216,255,104,.2);border-radius:50%;right:-155px;top:-210px;z-index:-1}
        .tf-hero-grid{min-height:660px;display:grid;grid-template-columns:1.05fr .95fr;gap:38px;align-items:center;padding-top:58px;padding-bottom:68px}
        .tf-kicker{display:flex;align-items:center;gap:10px;font:700 9px 'Space Mono',monospace;letter-spacing:.15em;text-transform:uppercase;color:#63806b}
        .tf-kicker:before{content:"";width:20px;height:2px;background:var(--coral);flex:none}
        .tf-kicker.is-inverse{color:var(--green)}
        .tf-kicker.is-inverse:before{background:var(--green)}
        .tf-hero h1{max-width:690px;font-size:clamp(58px,8vw,104px);line-height:.85;letter-spacing:-.092em;margin:27px 0 24px;font-weight:900}
        .tf-hero h1 em{font-family:'Instrument Serif',serif;color:var(--green);font-weight:400;letter-spacing:-.05em}
        .tf-hero-copy>p{max-width:470px;font-size:17px;line-height:1.6;color:#d2ddcf;margin:0}
        .tf-hero-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:29px}
        .tf-store{display:flex;align-items:center;gap:10px;min-width:174px;padding:10px 14px;border-radius:13px;background:var(--paper);color:var(--pine);box-shadow:0 12px 25px rgba(4,25,18,.16);transition:transform .2s ease}
        .tf-store:hover{transform:translateY(-3px)}
        .tf-store-mark{height:30px;width:30px;border-radius:9px;background:var(--pine);color:var(--green);display:grid;place-items:center;font-size:13px;font-weight:900}
        .tf-play-mark{background:var(--coral);color:white}
        .tf-store small,.tf-store b{display:block}
        .tf-store small{font:8px 'Space Mono',monospace;text-transform:uppercase;color:#526d5d}
        .tf-store b{font-size:12px;color:var(--pine)}
        .tf-store>svg{margin-left:auto;color:var(--coral)}
        .tf-hero-proof{margin-top:27px;display:flex;gap:19px;flex-wrap:wrap;color:#c8d7c2;font:9px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.06em}
        .tf-hero-proof span{display:flex;align-items:center;gap:7px}
        .tf-hero-proof svg{color:var(--green)}
        .tf-stage{height:490px;position:relative;max-width:510px;width:100%;margin:0 auto}
        .tf-stage-ring{position:absolute;border:1px solid rgba(216,255,104,.32);width:390px;height:390px;border-radius:50%;left:12%;top:6%}
        .tf-stage-ring:after{content:"";position:absolute;inset:35px;border:1px solid rgba(216,255,104,.21);border-radius:50%}
        .tf-hero-shot{position:absolute;z-index:2;left:28%;top:2%;width:245px;transform:rotate(2deg)}
        .tf-hero-shot .tf-image-window{border:0;border-radius:18px;box-shadow:0 28px 56px rgba(0,0,0,.3)}
        .tf-hero-shot img{height:auto;object-fit:contain}
        .tf-image-window{overflow:hidden;background:#e8eee2}
        .tf-image-window img{display:block;width:100%;height:auto}
        .tf-image-card{margin:0}
        .tf-image-card figcaption{margin-top:11px;font:8px 'Space Mono',monospace;letter-spacing:.08em;text-transform:uppercase}
        .tf-image-card figcaption span{display:block;margin-top:4px;font-size:8px;text-transform:none;letter-spacing:0;opacity:.7}
        .tf-float{position:absolute;z-index:4;padding:13px 15px;background:var(--paper);color:var(--pine);border-radius:15px;box-shadow:0 16px 30px rgba(0,0,0,.22)}
        .tf-float small{display:block;color:#728071;font:8px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.09em}
        .tf-float b{display:block;margin-top:5px;font-size:13px}
        .tf-float-one{left:0;top:23%;transform:rotate(-4deg)}
        .tf-float-two{right:0;bottom:16%;transform:rotate(3deg);background:var(--green)}
        .tf-float-two small{color:#4d6951}
        .tf-seal{position:absolute;z-index:5;right:3%;top:7%;width:86px;height:86px;border-radius:50%;display:grid;place-items:center;text-align:center;background:var(--coral);color:#fff6e9;font:700 9px 'Space Mono',monospace;line-height:1.45;text-transform:uppercase;transform:rotate(8deg)}
        .tf-strip{background:var(--green);color:var(--pine);display:flex;justify-content:center;gap:clamp(14px,4vw,50px);flex-wrap:wrap;padding:14px 22px;font:700 9px 'Space Mono',monospace;letter-spacing:.1em;text-transform:uppercase}
        .tf-strip span{display:flex;align-items:center;gap:8px}
        .tf-strip svg{width:14px;height:14px}
        .tf-intro{padding:110px 0 102px}
        .tf-intro-grid{display:grid;grid-template-columns:.82fr 1.18fr;gap:90px;align-items:start}
        .tf-intro h2,.tf-heading{font-size:clamp(44px,6.3vw,76px);line-height:.9;letter-spacing:-.08em;margin:19px 0;font-weight:900}
        .tf-intro h2 em,.tf-heading em{font-family:'Instrument Serif',serif;color:var(--coral);font-weight:400}
        .tf-intro-copy{border-left:1px solid #aebca9;padding:7px 0 0 30px;max-width:610px}
        .tf-intro-copy p{color:#506b5c;font-size:17px;line-height:1.7;margin:0 0 16px}
        .tf-note{display:flex;align-items:flex-start;gap:10px;margin-top:25px;padding:15px 17px;border-radius:13px;background:#e9eddf;color:#4e6958;font-size:12px;line-height:1.55}
        .tf-note svg{flex:none;color:var(--pine);margin-top:1px}
        .tf-trust{padding:98px 0 105px;background:#e7ecdf}
        .tf-trust-head{display:flex;justify-content:space-between;align-items:end;gap:36px}
        .tf-trust-head .tf-heading{max-width:690px;margin-bottom:0}
        .tf-trust-head>p{max-width:320px;color:var(--muted);font-size:14px;line-height:1.7;margin:0 0 5px}
        .tf-trust-layout{display:grid;grid-template-columns:.9fr 1.1fr;gap:34px;align-items:center;margin-top:48px}
        .tf-trust-notes{display:grid;gap:12px;align-content:center}
        .tf-trust-notes .tf-disclaimer{margin:0}
        .tf-small-disclaimer{margin:0;color:var(--muted);font-size:12px;line-height:1.6}
        .tf-score-card{background:var(--pine);color:var(--cream);padding:28px;border-radius:6px 34px 6px 34px;position:relative;overflow:hidden}
        .tf-score-card:after{content:"";position:absolute;width:230px;height:230px;border:1px solid rgba(216,255,104,.18);border-radius:50%;right:-96px;top:-116px}
        .tf-score-eyebrow{color:var(--green);font:700 9px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.14em}
        .tf-score-card h3{font-size:34px;line-height:.95;letter-spacing:-.07em;margin:19px 0 12px;max-width:350px}
        .tf-score-card h3 em{font-family:'Instrument Serif',serif;color:var(--green);font-weight:400}
        .tf-score-card>p{color:#c8d7c2;font-size:13px;line-height:1.65;max-width:380px}
        .tf-score-steps{display:grid;gap:0;margin-top:23px}
        .tf-score-step{display:grid;grid-template-columns:33px 1fr;gap:12px;border-top:1px solid rgba(226,236,222,.18);padding:13px 0}
        .tf-step-mark{height:27px;width:27px;border-radius:50%;display:grid;place-items:center;background:var(--green);color:var(--pine);font:700 10px 'Space Mono',monospace}
        .tf-score-step b{display:block;font-size:12px}
        .tf-score-step span{display:block;color:#c1d0bd;font-size:11px;line-height:1.5;margin-top:3px}
        .tf-trust-visual{position:relative}
        .tf-trust-visual .tf-image-window{border:8px solid var(--paper);border-radius:22px;box-shadow:0 19px 44px rgba(23,59,49,.13)}
        .tf-trust-visual img{height:440px;object-fit:cover;object-position:top}
        .tf-trust-visual figcaption{color:#667d6c}
        .tf-disclaimer{margin-top:22px;border-left:3px solid var(--coral);padding:12px 15px;background:rgba(255,253,247,.72);font-size:11px;line-height:1.6;color:#5b7163}
        .tf-disclaimer b{color:var(--pine)}
        .tf-ways{padding:108px 0;background:var(--paper)}
        .tf-ways-top{display:flex;justify-content:space-between;align-items:end;gap:30px}
        .tf-ways-top>p{max-width:370px;color:var(--muted);line-height:1.65;font-size:14px;margin:0 0 7px}
        .tf-way-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:13px;margin-top:42px}
        .tf-way{min-height:215px;padding:23px;border-top:1px solid var(--line);position:relative}
        .tf-way:nth-child(1){background:var(--green)}
        .tf-way:nth-child(2){background:#f8d8ca}
        .tf-way:nth-child(3){background:#e7ecdf}
        .tf-way-top{display:flex;align-items:center;justify-content:space-between}
        .tf-way small{font:700 9px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.11em;color:#58705d}
        .tf-way-icon{height:37px;width:37px;border-radius:50%;background:var(--pine);color:var(--green);display:grid;place-items:center}
        .tf-way h3{font-size:27px;letter-spacing:-.06em;margin:27px 0 7px}
        .tf-way p{margin:0;max-width:290px;color:#526b5b;font-size:13px;line-height:1.6}
        .tf-simple-features{display:flex;flex-wrap:wrap;gap:9px;margin-top:30px}
        .tf-simple-features span{display:inline-flex;align-items:center;gap:8px;padding:12px 15px;border-radius:999px;background:#e7ecdf;color:var(--pine);font-size:12px;font-weight:800}
        .tf-simple-features svg{color:var(--coral)}
        .tf-dating{margin-top:55px;background:var(--deep);color:var(--cream);display:grid;grid-template-columns:1.05fr .95fr;gap:38px;align-items:center;padding:35px;border-radius:4px 34px 4px 34px}
        .tf-dating .tf-kicker{color:var(--green)}
        .tf-dating h3{font-size:clamp(34px,4.5vw,56px);line-height:.9;letter-spacing:-.08em;margin:19px 0 14px}
        .tf-dating h3 em{font-family:'Instrument Serif',serif;color:var(--green);font-weight:400}
        .tf-dating p{max-width:470px;color:#c7d4c1;font-size:14px;line-height:1.7}
        .tf-dating-rule{display:flex;gap:10px;align-items:flex-start;padding:13px 0;border-top:1px solid rgba(231,239,224,.22);font-size:12px;line-height:1.55;color:#e4ebdd}
        .tf-dating-rule svg{flex:none;color:var(--green)}
        .tf-dating-image{max-width:280px;justify-self:center;transform:rotate(2deg)}
        .tf-dating-image .tf-image-window{border:7px solid var(--cream);border-radius:22px}
        .tf-dating-image img{height:360px;object-fit:cover;object-position:top}
        .tf-dating-image figcaption{color:#cad8c3}
        .tf-boundaries{padding:100px 0;background:var(--coral);color:#fff7e9;position:relative}
        .tf-boundaries-grid{display:grid;grid-template-columns:.95fr 1.05fr;gap:66px;align-items:center}
        .tf-boundaries .tf-kicker{color:#fff0da}
        .tf-boundaries h2{font-size:clamp(44px,6.5vw,78px);line-height:.88;letter-spacing:-.085em;margin:20px 0}
        .tf-boundaries h2 em{font-family:'Instrument Serif',serif;font-weight:400}
        .tf-boundaries-copy>p{color:#fff0dc;font-size:15px;line-height:1.7;max-width:485px}
        .tf-boundary-list{display:grid;grid-template-columns:1fr 1fr;gap:0 16px;margin-top:24px}
        .tf-boundary-list span{display:flex;gap:9px;align-items:flex-start;border-top:1px solid rgba(255,248,231,.45);padding:12px 0;font-size:11px;line-height:1.45}
        .tf-boundary-list svg{flex:none;color:var(--green)}
        .tf-reveal-image{max-width:350px;justify-self:center;position:relative;transform:rotate(-2deg)}
        .tf-reveal-image .tf-image-window{border:8px solid var(--cream);border-radius:22px;box-shadow:0 22px 48px rgba(81,34,20,.2)}
        .tf-reveal-image img{height:440px;object-fit:cover;object-position:top}
        .tf-reveal-image figcaption{color:#fff1de}
        .tf-reveal-stamp{position:absolute;right:-16px;bottom:84px;padding:12px 15px;background:var(--green);color:var(--pine);font:700 8px 'Space Mono',monospace;letter-spacing:.1em;transform:rotate(4deg)}
        .tf-places{padding:100px 0;background:#f0eadb}
        .tf-place-grid{display:grid;grid-template-columns:1fr .85fr;gap:70px;align-items:center}
        .tf-place-grid h2{font-size:clamp(42px,6vw,70px);line-height:.91;letter-spacing:-.08em;margin:18px 0}
        .tf-place-grid h2 em{font-family:'Instrument Serif',serif;color:var(--coral);font-weight:400}
        .tf-place-grid p{max-width:470px;color:#596e5e;font-size:15px;line-height:1.7}
        .tf-place-list{display:grid;grid-template-columns:1fr 1fr;gap:0 20px;margin-top:24px}
        .tf-place-list span{display:flex;align-items:center;gap:9px;border-top:1px solid #ccd4c5;padding:13px 0;font-size:12px;font-weight:700}
        .tf-place-list svg{color:var(--coral);flex:none}
        .tf-place-image{max-width:365px;justify-self:center;transform:rotate(2deg)}
        .tf-place-image .tf-image-window{border:8px solid var(--paper);border-radius:22px;box-shadow:0 18px 40px rgba(23,59,49,.12)}
        .tf-place-image img{height:450px;object-fit:cover;object-position:top}
        .tf-place-image figcaption{color:#647b68}
        .tf-faq{padding:98px 0}
        .tf-faq-grid{display:grid;grid-template-columns:.72fr 1.28fr;gap:75px}
        .tf-faq h2{font-size:clamp(42px,5.4vw,64px);line-height:.91;letter-spacing:-.08em;margin:19px 0}
        .tf-faq h2 em{font-family:'Instrument Serif',serif;color:var(--coral);font-weight:400}
        .tf-faq-intro p{max-width:280px;color:var(--muted);font-size:13px;line-height:1.65}
        .tf-faq-row{border-top:1px solid #cdd7ca}
        .tf-faq-row:last-child{border-bottom:1px solid #cdd7ca}
        .tf-faq-row button{width:100%;display:flex;justify-content:space-between;align-items:center;gap:15px;border:0;background:none;text-align:left;padding:20px 0;color:var(--pine);font-weight:800;font-size:14px;cursor:pointer}
        .tf-faq-row button svg{flex:none;transition:transform .2s}
        .tf-faq-row button[aria-expanded="true"] svg{transform:rotate(180deg)}
        .tf-faq-answer{padding:0 42px 19px 0;color:#5c7463;font-size:13px;line-height:1.7}
        .tf-download{background:var(--green);text-align:center;padding:92px 0}
        .tf-download .tf-kicker{justify-content:center;color:var(--pine)}
        .tf-download h2{max-width:760px;margin:20px auto 14px;font-size:clamp(48px,7.8vw,88px);line-height:.88;letter-spacing:-.09em}
        .tf-download h2 em{font-family:'Instrument Serif',serif;color:var(--coral);font-weight:400}
        .tf-download>div>p{max-width:450px;margin:0 auto;color:#4f6954;font-size:14px;line-height:1.7}
        .tf-download-actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:25px}
        .tf-download-note{margin-top:18px;color:#5e755e;font:8px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.1em}
        .tf-footer{background:var(--pine);color:var(--cream);padding:30px 0}
        .tf-footer-row{display:flex;align-items:center;justify-content:space-between;gap:22px}
        .tf-footer-links{display:flex;gap:22px;flex-wrap:wrap;color:#c7d5c0;font-size:11px}
        .tf-footer-links a:hover{color:var(--green)}
        .tf-footer-note{color:#b1c4aa;font:8px 'Space Mono',monospace;text-transform:uppercase;letter-spacing:.1em}
        @media(max-width:850px){
          .tf-wrap{width:min(100% - 38px,650px)}
          .tf-header{height:66px;padding:0 19px}
          .tf-nav{gap:14px}
          .tf-nav a:not(.tf-nav-cta){display:none}
          .tf-hero-grid{grid-template-columns:1fr;gap:8px;padding-top:53px;padding-bottom:45px}
          .tf-hero-copy{max-width:630px}
          .tf-hero h1{font-size:clamp(58px,11vw,88px)}
          .tf-stage{height:410px;max-width:500px}
          .tf-stage-ring{width:320px;height:320px;left:17%}
          .tf-hero-shot{width:190px;left:32%}
          .tf-hero-shot img{height:auto}
          .tf-seal{width:72px;height:72px;font-size:8px}
          .tf-intro{padding:76px 0}
          .tf-intro-grid,.tf-trust-layout,.tf-boundaries-grid,.tf-place-grid{grid-template-columns:1fr;gap:32px}
          .tf-intro-grid{gap:20px}
          .tf-intro-copy{margin-left:0}
          .tf-trust{padding:76px 0}
          .tf-trust-head,.tf-ways-top{display:block}
          .tf-trust-head>p,.tf-ways-top>p{margin-top:17px}
          .tf-trust-visual{max-width:430px}
          .tf-way-grid{grid-template-columns:1fr;gap:9px}
          .tf-way{min-height:175px}
          .tf-dating{grid-template-columns:1fr;padding:26px;gap:23px}
          .tf-dating-image{max-width:260px}
          .tf-boundaries{padding:76px 0}
          .tf-reveal-image{max-width:320px}
          .tf-place-image{max-width:320px}
          .tf-faq-grid{grid-template-columns:1fr;gap:15px}
        }
        @media(max-width:620px){
          .tf-wrap{width:calc(100% - 36px)}
          .tf-header{padding:0 17px}
          .tf-nav{display:none;position:absolute;top:65px;left:0;right:0;background:var(--cream);padding:12px 18px 19px;border-bottom:1px solid var(--line);align-items:stretch;gap:5px}
          .tf-nav.is-open{display:flex;flex-direction:column}
          .tf-nav a:not(.tf-nav-cta){display:block;padding:12px 4px;border-bottom:1px solid var(--line)}
          .tf-nav-cta{text-align:center;margin-top:7px}
          .tf-menu{display:grid}
          .tf-hero-grid{padding-top:43px;padding-bottom:29px}
          .tf-hero h1{font-size:clamp(56px,14.7vw,78px);margin:22px 0 17px}
          .tf-hero-copy>p{font-size:15px}
          .tf-hero-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
          .tf-store{min-width:0;padding:9px 8px;gap:7px}
          .tf-store b{font-size:10px}
          .tf-store small{font-size:6px}
          .tf-store-mark{height:27px;width:27px}
          .tf-store>svg{width:12px}
          .tf-hero-proof{font-size:8px;gap:10px;margin-top:18px}
          .tf-stage{height:340px}
          .tf-stage-ring{width:250px;height:250px;left:13%;top:9%}
          .tf-stage-ring:after{inset:25px}
          .tf-hero-shot{width:155px;left:31%;top:2%}
          .tf-hero-shot .tf-image-window{border-radius:14px}
          .tf-hero-shot img{height:auto}
          .tf-float{padding:9px 10px}
          .tf-float b{font-size:10px}
          .tf-float small{font-size:6px}
          .tf-float-one{left:-1%;top:23%}
          .tf-float-two{right:-1%;bottom:13%}
          .tf-seal{width:60px;height:60px;right:2%;top:8%;font-size:7px}
          .tf-strip{justify-content:flex-start;gap:13px;white-space:nowrap;overflow:hidden;font-size:7px;padding:12px 14px}
          .tf-strip span{gap:5px}
          .tf-intro,.tf-trust,.tf-ways,.tf-faq{padding:66px 0}
          .tf-intro h2,.tf-heading{font-size:clamp(43px,12vw,62px)}
          .tf-intro-copy{padding-left:18px}
          .tf-intro-copy p{font-size:15px}
          .tf-trust-layout{margin-top:30px}
          .tf-score-card{padding:21px;border-radius:4px 25px 4px 25px}
          .tf-score-card h3{font-size:31px}
          .tf-trust-visual img{height:380px}
          .tf-way-grid{margin-top:27px}
          .tf-way{min-height:160px;padding:18px}
          .tf-way h3{margin:18px 0 6px}
          .tf-dating{margin-top:31px;padding:21px}
          .tf-dating-image img{height:320px}
          .tf-boundaries{padding:66px 0}
          .tf-boundaries h2{font-size:clamp(43px,12vw,64px)}
          .tf-boundary-list{gap:0 10px}
          .tf-boundary-list span{font-size:10px}
          .tf-reveal-image img{height:380px}
          .tf-place-grid h2{font-size:clamp(43px,12vw,64px)}
          .tf-place-list{gap:0 10px}
          .tf-place-list span{font-size:10px}
          .tf-place-image img{height:390px}
          .tf-faq-grid{gap:5px}
          .tf-download{padding:67px 0}
          .tf-download h2{font-size:clamp(48px,13vw,73px)}
          .tf-download-actions{display:grid;grid-template-columns:1fr;max-width:245px;margin:23px auto 0}
          .tf-footer-row{align-items:flex-start;flex-direction:column}
          .tf-footer-links{gap:14px}
        }
        @keyframes tf-enter{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        .tf-hero-copy,.tf-stage{animation:tf-enter .65s ease both}
        .tf-stage{animation-delay:.12s}
        @media(prefers-reduced-motion:reduce){
          .tf-page *, .tf-page *:before,.tf-page *:after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
        }
      `}</style>

      <header className="tf-header">
        <a href="#top" className="tf-brand" aria-label="Met home">
          <span className="tf-brand-mark">M</span>met
        </a>
        <nav className={`tf-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          {navItems.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setMenuOpen(false)}>{label}</a>
          ))}
          <a className="tf-nav-cta" href="#download" onClick={() => setMenuOpen(false)}>Get Met <ArrowUpRight size={14} /></a>
        </nav>
        <button
          type="button"
          className="tf-menu"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </header>

      <main>
        <section className="tf-hero">
          <div className="tf-wrap tf-hero-grid">
            <div className="tf-hero-copy">
              <Kicker inverse>Met: Trusted Dating &amp; Plans</Kicker>
              <h1>Dating with <em>trust.</em></h1>
              <p>Real encounter reviews. More context before you connect. Dating for adults 18+.</p>
              <div className="tf-hero-actions">
                <StoreLink store="apple" />
                <StoreLink store="google" />
              </div>
              <div className="tf-hero-proof">
                <span><ShieldCheck size={14} /> Reviews from real encounters</span>
                <span><Heart size={14} /> Mutual likes, then chat</span>
              </div>
            </div>
            <div className="tf-stage" aria-label="Met app interface illustration">
              <div className="tf-stage-ring" />
              <ImageCard
                src={images.dating}
                alt="Met Google Play Dating screenshot promoting Trust Score on every profile"
                label="Met Dating · Trust Score"
                className="tf-hero-shot"
              />
              <div className="tf-float tf-float-one"><small>Trust Score</small><b>Built from real encounters.</b></div>
              <div className="tf-float tf-float-two"><small>Dating · 18+</small><b>Mutual likes make a match.</b></div>
              <div className="tf-seal">Dating<br />with<br />trust</div>
            </div>
          </div>
        </section>

        <div className="tf-strip" aria-label="Met features">
          <span><Heart /> Dating for adults</span><span><ShieldCheck /> Trust Score</span>
          <span><CalendarDays /> Plans &amp; Hangouts</span><span><MapPin /> Nearby places</span>
        </div>

        <section className="tf-trust" id="trust">
          <div className="tf-wrap">
            <div className="tf-trust-head">
              <div><Kicker>Trust Score</Kicker><h2 className="tf-heading">Built from <em>real encounters.</em></h2></div>
              <p>More context before you connect.</p>
            </div>
            <div className="tf-trust-layout">
              <article className="tf-score-card">
                <div className="tf-score-eyebrow">What counts</div>
                <h3>Reviews from <em>real encounters.</em></h3>
                <p>More credible members’ reviews carry more weight. An approved photo comparison also informs the score.</p>
              </article>
              <div className="tf-trust-notes">
                <div className="tf-disclaimer"><b>Optional checks:</b> Selfie and government-ID reviews are done manually by Met admins.</div>
                <p className="tf-small-disclaimer">Trust Score and reviews do not prove identity or guarantee safety.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="tf-ways" id="dating">
          <div className="tf-wrap">
            <div className="tf-ways-top">
              <div><Kicker>Dating · 18+</Kicker><h2 className="tf-heading">Mutual likes.<br /><em>Then chat.</em></h2></div>
              <p>Like each other to match. Start a conversation when you’re both ready.</p>
            </div>
            <div className="tf-simple-features" id="plans">
              <span><CalendarDays size={16} /> Plans</span>
              <span><UsersRound size={16} /> Hangouts</span>
              <span><MapPin size={16} /> Events &amp; places</span>
            </div>
          </div>
        </section>

        <section className="tf-download" id="download">
          <div className="tf-wrap">
            <Kicker>Met: Trusted Dating &amp; Plans</Kicker>
            <h2>Dating with <em>trust.</em></h2>
            <p>Dating for adults 18+.</p>
            <div className="tf-download-actions"><StoreLink store="apple" /><StoreLink store="google" /></div>
          </div>
        </section>
      </main>

      <footer className="tf-footer">
        <div className="tf-wrap tf-footer-row">
          <a href="#top" className="tf-brand" aria-label="Met home"><span className="tf-brand-mark">M</span>met</a>
          <div className="tf-footer-links"><a href="#trust">Trust Score</a><a href="#dating">Dating 18+</a><a href="https://met-app.org" target="_blank" rel="noreferrer">met-app.org <ArrowUpRight size={12} /></a></div>
          <div className="tf-footer-note">Met: Trusted Dating &amp; Plans</div>
        </div>
      </footer>
    </div>
  );
}
