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
import { DownloadButtons, Mark } from "../components/MetLandingParts";
import { venueApplicationHref } from "../lib/analytics";
import "./MetTrustFirstHome.css";

const datingScreenshot = "/images/met-play-dating-trust.webp";

const navigation = [
  { label: "Trust Score", href: "#trust" },
  { label: "Dating 18+", href: "#dating" },
  { label: "Plans & events", href: "#plans" },
];

function Kicker({
  children,
  inverse = false,
}: {
  children: ReactNode;
  inverse?: boolean;
}) {
  return (
    <p className={`tf-kicker${inverse ? " is-inverse" : ""}`}>
      {children}
    </p>
  );
}

function StoreLinks({ location }: { location: string }) {
  return (
    <div className="tf-app-links met-app-links">
      <DownloadButtons location={location} />
    </div>
  );
}

export default function MetTrustFirstHome() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="tf-page" id="top">
      <header className="tf-header">
        <a href="#top" className="tf-brand" aria-label="Met home">
          <Mark />
        </a>
        <nav
          id="met-home-navigation"
          className={`tf-nav${menuOpen ? " is-open" : ""}`}
          aria-label="Main navigation"
        >
          {navigation.map(({ label, href }) => (
            <a key={href} href={href} onClick={() => setMenuOpen(false)}>
              {label}
            </a>
          ))}
          <a
            className="tf-nav-cta"
            href="#download"
            onClick={() => setMenuOpen(false)}
          >
            Get Met <ArrowUpRight size={14} />
          </a>
        </nav>
        <button
          type="button"
          className="tf-menu"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="met-home-navigation"
          data-testid="button-mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </header>

      <main>
        <section className="tf-hero" aria-labelledby="met-home-title">
          <div className="tf-wrap tf-hero-grid">
            <div className="tf-hero-copy">
              <Kicker inverse>Met: Trusted Dating &amp; Plans</Kicker>
              <h1 id="met-home-title">
                Dating with <em>trust.</em>
              </h1>
              <p>
                Real encounter reviews. More context before you connect. Dating
                for adults 18+.
              </p>
              <div className="tf-hero-actions">
                <StoreLinks location="hero" />
              </div>
              <div className="tf-hero-proof">
                <span>
                  <ShieldCheck size={14} /> Reviews from real encounters
                </span>
                <span>
                  <Heart size={14} /> Mutual likes, then chat
                </span>
              </div>
            </div>

            <div className="tf-stage">
              <div className="tf-stage-ring" aria-hidden="true" />
              <figure className="tf-image-card tf-hero-shot">
                <div className="tf-image-window">
                  <img
                    src={datingScreenshot}
                    alt="Met Dating screenshot from Google Play showing a profile and its Trust Score"
                    width={1080}
                    height={1920}
                    loading="eager"
                    decoding="async"
                  />
                </div>
                <figcaption>
                  Met Dating · Trust Score
                  <span>Official Google Play screenshot</span>
                </figcaption>
              </figure>
              <div className="tf-float tf-float-one" aria-hidden="true">
                <small>Trust Score</small>
                <b>Built from real encounters.</b>
              </div>
              <div className="tf-float tf-float-two" aria-hidden="true">
                <small>Dating · 18+</small>
                <b>Mutual likes make a match.</b>
              </div>
              <div className="tf-seal" aria-hidden="true">
                Dating
                <br />
                with
                <br />
                trust
              </div>
            </div>
          </div>
        </section>

        <div className="tf-strip" aria-label="Met features">
          <span>
            <Heart /> Dating for adults
          </span>
          <span>
            <ShieldCheck /> Trust Score
          </span>
          <span>
            <CalendarDays /> Plans &amp; Hangouts
          </span>
        </div>

        <section className="tf-trust" id="trust" aria-labelledby="trust-title">
          <div className="tf-wrap">
            <div className="tf-trust-head">
              <div>
                <Kicker>Trust Score</Kicker>
                <h2 className="tf-heading" id="trust-title">
                  Built from <em>real encounters.</em>
                </h2>
              </div>
              <p>More context before you connect.</p>
            </div>
            <div className="tf-trust-layout">
              <article className="tf-score-card">
                <div className="tf-score-eyebrow">What counts</div>
                <h3>
                  Reviews from <em>real encounters.</em>
                </h3>
                <p>
                  More credible members’ reviews carry more weight. An approved
                  photo comparison also informs the score.
                </p>
              </article>
              <div className="tf-trust-notes">
                <div className="tf-disclaimer">
                  <b>Optional checks:</b> Selfie and government-ID reviews are
                  done manually by Met admins.
                </div>
                <p className="tf-small-disclaimer">
                  Trust Score and reviews do not prove identity or guarantee
                  safety.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section className="tf-ways" id="dating" aria-labelledby="dating-title">
          <div className="tf-wrap">
            <div className="tf-ways-top">
              <div>
                <Kicker>Dating · 18+</Kicker>
                <h2 className="tf-heading" id="dating-title">
                  Mutual likes.
                  <br />
                  <em>Then chat.</em>
                </h2>
              </div>
              <p>
                Like each other to match. Start a conversation when you’re both
                ready.
              </p>
            </div>
            <div className="tf-simple-features" id="plans">
              <span>
                <CalendarDays size={16} /> Plans
              </span>
              <span>
                <UsersRound size={16} /> Hangouts
              </span>
              <span>
                <MapPin size={16} /> Events &amp; places
              </span>
            </div>
          </div>
        </section>

        <section className="tf-download" id="download">
          <div className="tf-wrap">
            <Kicker>Met: Trusted Dating &amp; Plans</Kicker>
            <h2>
              Dating with <em>trust.</em>
            </h2>
            <p>Dating for adults 18+.</p>
            <StoreLinks location="guest_section" />
          </div>
        </section>
      </main>

      <footer className="tf-footer">
        <div className="tf-wrap tf-footer-row">
          <a href="#top" className="tf-footer-brand" aria-label="Met home">
            <Mark light />
          </a>
          <nav className="tf-footer-links" aria-label="Footer navigation">
            <a href="#trust">Trust Score</a>
            <a href="#dating">Dating 18+</a>
            <a href={venueApplicationHref("footer")} data-testid="link-footer-venue-apply">
              For venues
            </a>
            <a href="/venues" data-testid="link-footer-venue-details">
              Venue details
            </a>
            <a href="/guides/">Travel guides</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms" data-testid="link-footer-terms">
              Terms
            </a>
            <a href="mailto:metapp.contact@gmail.com">Contact</a>
          </nav>
          <span className="tf-footer-note">
            © {new Date().getFullYear()} Met · Trusted Dating &amp; Plans
          </span>
        </div>
      </footer>
    </div>
  );
}
