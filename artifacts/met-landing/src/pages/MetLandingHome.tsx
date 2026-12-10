import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Compass,
  Gift,
  MapPin,
  Menu,
  MessageCircle,
  Radio,
  ShieldCheck,
  X,
} from "lucide-react";
import { DownloadButtons, Mark } from "../components/MetLandingParts";
import { venueApplicationHref } from "../lib/analytics";
import "./MetLandingHome.css";

const images = {
  home: "/images/met-home-2026.png",
  events: "/images/met-venue-2026.png",
  checkin: "/images/met-checkin-2026.png",
  encounters: "/images/met-encounters-2026.png",
};

const questions = [
  {
    question: "Is Met a dating app?",
    answer:
      "Met is a social app for finding plans, hangouts, events, places and people who share your interests. You decide what kind of connection you are looking for.",
  },
  {
    question: "How do encounter reveals work?",
    answer:
      "Nearby encounters stay private by default. Identity and social details are shared only when both people agree to reveal.",
  },
  {
    question: "Does Met keep a history of where I have been?",
    answer:
      "Met does not keep a continuous GPS location history. Nearby visibility is optional, and you control when you are visible.",
  },
  {
    question: "What can venues do on Met?",
    answer:
      "Venues can share events and announcements, welcome check-ins, offer rewards, and give visitors a Guestbook for notes.",
  },
  {
    question: "How do I register my venue?",
    answer: (
      <>
        Apply using Met’s{" "}
        <a href={venueApplicationHref("faq")} className="met-inline-link">
          venue application form
        </a>
        . Applications are free and reviewed before approval.
      </>
    ),
  },
];

function AppLinks({ location, light = false }: { location: string; light?: boolean }) {
  return (
    <div className={light ? "met-app-links met-app-links-light" : "met-app-links"}>
      <DownloadButtons location={location} />
    </div>
  );
}

function ScreenCard({
  src,
  alt,
  label,
  className = "",
}: {
  src: string;
  alt: string;
  label: string;
  className?: string;
}) {
  return (
    <figure className={`met-screen-card ${className}`}>
      <div className="met-screen-frame">
        <img src={src} alt={alt} loading="lazy" />
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export default function MetLandingHome() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);
  const navLinks = [
    { label: "How it works", href: "#how" },
    { label: "Plans & events", href: "#ways" },
    { label: "For venues", href: "#venues" },
    { label: "Travel guides", href: "/guides/" },
  ];

  return (
    <div className="met-home">
      <header className="met-home-header">
        <div className="met-home-header-inner">
          <a href="#top" data-testid="link-brand" aria-label="Met home">
            <Mark />
          </a>
          <nav
            id="met-home-navigation"
            className={menuOpen ? "met-home-nav met-home-nav-open" : "met-home-nav"}
            aria-label="Main navigation"
          >
            {navLinks.map(({ label, href }) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                data-testid={href === "#venues" ? "link-nav-venues" : undefined}
              >
                {label}
              </a>
            ))}
            <a
              className="met-home-nav-cta"
              href={venueApplicationHref("header")}
              data-testid="link-nav-apply"
              onClick={() => setMenuOpen(false)}
            >
              For venues <ArrowUpRight size={14} />
            </a>
          </nav>
          <button
            className="met-home-menu"
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="met-home-navigation"
            data-testid="button-mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </header>

      <main id="top">
        <section className="met-home-hero">
          <div className="met-route-texture" aria-hidden="true" />
          <div className="met-home-wrap met-hero-grid">
            <div className="met-hero-copy">
              <p className="met-eyebrow met-eyebrow-light">A little more life, out there</p>
              <h1>
                Make room for <em>the good</em> kind of plans.
              </h1>
              <p className="met-hero-description">
                Find your people in the places you love. Met brings Plans,
                Hangouts, Events and nearby discovery into one more human way
                to meet.
              </p>
              <div className="met-hero-download">
                <AppLinks location="hero" light />
              </div>
              <div className="met-hero-assurances">
                <span><Compass size={15} /> Your city, in motion</span>
                <span><ShieldCheck size={15} /> You choose what you share</span>
              </div>
              <a
                className="met-hero-venue-link"
                href={venueApplicationHref("hero")}
                data-testid="link-hero-venue-apply"
              >
                Bring your venue to Met <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="met-hero-stage" aria-label="Illustrative Met app preview">
              <div className="met-orbit met-orbit-outer" />
              <div className="met-orbit met-orbit-inner" />
              <div className="met-hero-phone">
                <img
                  width={1320}
                  height={2868}
                  src={images.home}
                  alt="Illustrative Met home screen with a social map and featured venues"
                />
              </div>
              <div className="met-floating-card met-floating-card-top">
                <small>Find your next stop</small>
                <strong>Somewhere worth staying.</strong>
              </div>
              <div className="met-floating-card met-floating-card-bottom">
                <small><MapPin size={12} /> Neighborhood note</small>
                <strong>There’s more to this place.</strong>
              </div>
              <div className="met-hero-stamp">Out there<br />together</div>
            </div>
          </div>
          <div className="met-hero-route" aria-label="Discover, check in, connect">
            <span>01 / Notice the neighborhood</span>
            <span>02 / Find the hub</span>
            <span>03 / Make a plan</span>
          </div>
        </section>

        <div className="met-home-ribbon" aria-label="Plans, people and places">
          <div className="met-ribbon-track">
            <span>Plans with your people</span><b>•</b>
            <span>New faces, familiar places</span><b>•</b>
            <span>A city with a pulse</span><b>•</b>
            <span>Plans with your people</span><b>•</b>
            <span>New faces, familiar places</span>
          </div>
        </div>

        <section className="met-origin" id="how">
          <div className="met-home-wrap met-origin-grid">
            <div>
              <p className="met-eyebrow">It started with a missed moment</p>
              <h2>A good meeting shouldn’t end with <em>“oh well.”</em></h2>
            </div>
            <div className="met-origin-copy">
              <p>
                Years ago, Met’s founder met someone who offered a wonderful
                opportunity. They had a real conversation, then went their
                separate ways—with no easy way to find each other again.
              </p>
              <p>
                That familiar frustration sparked a bigger question: what if
                the places and moments we share made it easier to keep a
                connection going?
              </p>
              <p>
                Met grew from that thought. Not a shortcut to knowing someone,
                but a thoughtful way to make more room for plans, shared
                interests and people you cross paths with.
              </p>
              <span className="met-origin-signoff">A social app for real-world connection</span>
            </div>
          </div>
        </section>

        <section className="met-how" aria-labelledby="met-how-title">
          <div className="met-home-wrap">
            <div className="met-section-heading">
              <div>
                <p className="met-eyebrow">A simple way to get out there</p>
                <h2 id="met-how-title">The moment is yours.<br /><em>Make something of it.</em></h2>
              </div>
              <p>
                Start with what you like, find what’s happening around you, and
                let a good place bring people together.
              </p>
            </div>
            <div className="met-steps">
              <article className="met-step">
                <span className="met-step-number">01</span>
                <span className="met-step-icon"><Compass size={20} /></span>
                <h3>Look around</h3>
                <p>Discover nearby venues and the communities that gather there.</p>
              </article>
              <article className="met-step met-step-featured">
                <span className="met-step-number">02</span>
                <span className="met-step-icon"><CalendarDays size={20} /></span>
                <h3>Find your kind of plan</h3>
                <p>Make an invitation, keep it casual, or find an event to join.</p>
              </article>
              <article className="met-step">
                <span className="met-step-number">03</span>
                <span className="met-step-icon"><MessageCircle size={20} /></span>
                <h3>Let hello happen</h3>
                <p>Connect over a shared interest and choose what you want to share.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="met-ways" id="ways">
          <div className="met-home-wrap">
            <div className="met-section-heading">
              <div>
                <p className="met-eyebrow">Three ways to get together</p>
                <h2>Same city.<br /><em>Different plans.</em></h2>
              </div>
              <p>
                Every good day has its own shape. Invite a friend, keep it
                relaxed, or gather around an event already on the calendar.
              </p>
            </div>
            <div className="met-way-grid">
              <article className="met-way-card">
                <span className="met-way-index">01 / Make it a plan</span>
                <CalendarDays size={24} />
                <h3>Plans</h3>
                <p>Invite your connections to a specific activity, time and place.</p>
              </article>
              <article className="met-way-card met-way-card-dark">
                <span className="met-way-index">02 / Keep it open</span>
                <Radio size={24} />
                <h3>Hangouts</h3>
                <p>Put out a relaxed invitation and welcome others to join in.</p>
              </article>
              <article className="met-way-card met-way-card-lime">
                <span className="met-way-index">03 / Show up for it</span>
                <MapPin size={24} />
                <h3>Events</h3>
                <p>Discover what’s happening at venues and in your community.</p>
              </article>
            </div>
            <div className="met-feature-row">
              <ScreenCard
                src={images.events}
                alt="Illustrative Met venue page featuring events and gathering options"
                label="A place with something on"
              />
              <div className="met-feature-copy">
                <p className="met-eyebrow">Your calendar can get interesting</p>
                <h3>A reason to go.<br /><em>People to go with.</em></h3>
                <p>
                  Meet a friend for a Plan, drop into a Hangout, or find an
                  Event that pulls you out the door.
                </p>
                <a className="met-text-link" href="#download">
                  Find your next thing <ArrowRight size={16} />
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="met-venues" id="venues">
          <div className="met-home-wrap met-venues-grid">
            <div className="met-venues-copy">
              <p className="met-eyebrow">For the places that bring us together</p>
              <h2>Make your place part of <em>the story.</em></h2>
              <p>
                Put your venue on Met’s nearby map—and give every visit more
                ways to become a good memory.
              </p>
              <div className="met-venue-features">
                <span><Check size={16} /> Guest check-ins</span>
                <span><Check size={16} /> Visitor rewards</span>
                <span><Check size={16} /> Events & announcements</span>
                <span><Check size={16} /> Guestbook notes</span>
              </div>
              <div className="met-venue-actions">
                <a
                  href={venueApplicationHref("venue_section")}
                  data-testid="link-venue-apply"
                  className="met-button met-button-dark"
                >
                  Apply for your venue <ArrowUpRight size={16} />
                </a>
                <a
                  href="/venues"
                  data-testid="link-venue-details"
                  className="met-button met-button-outline"
                >
                  Venue details <ArrowRight size={16} />
                </a>
              </div>
              <p className="met-small-note">Free to apply · reviewed before approval</p>
            </div>
            <ScreenCard
              src={images.checkin}
              alt="Illustrative Met venue page with check-in and reward information"
              label="A check-in marks the visit"
              className="met-venue-screen"
            />
          </div>
          <div className="met-home-wrap met-venue-detail-strip">
            <div><Gift size={20} /><strong>Rewards</strong><span>Give regulars a reason to return.</span></div>
            <div><CalendarDays size={20} /><strong>Events</strong><span>Put what’s coming up on the map.</span></div>
            <div><MessageCircle size={20} /><strong>Guestbook</strong><span>Let visitors leave a note from their visit.</span></div>
          </div>
        </section>

        <section className="met-encounters">
          <div className="met-home-wrap met-encounters-grid">
            <div>
              <p className="met-eyebrow met-eyebrow-light">Good connections need good boundaries</p>
              <h2>Cross paths.<br /><em>Choose the hello.</em></h2>
              <p>
                Met helps you notice nearby encounters. A passing moment stays
                private unless both people agree to reveal their identity and
                share social details.
              </p>
              <p>
                Nearby visibility is yours to control. Shared interests can
                start a conversation; mutual agreement decides what comes next.
              </p>
              <a className="met-text-link met-text-link-light" href="/privacy">
                Read about privacy <ArrowUpRight size={16} />
              </a>
            </div>
            <ScreenCard
              src={images.encounters}
              alt="Illustrative Met encounters screen with mutual reveal controls"
              label="Identity reveals are mutual"
              className="met-encounter-screen"
            />
          </div>
        </section>

        <section className="met-travel" aria-labelledby="met-travel-title">
          <div className="met-home-wrap">
            <div className="met-section-heading">
              <div>
                <p className="met-eyebrow">Met travel notes · around the world</p>
                <h2 id="met-travel-title">Go somewhere.<br /><em>Remember more.</em></h2>
              </div>
              <a href="/guides/" data-testid="link-home-all-travel-guides" className="met-text-link">
                Browse all guides <ArrowRight size={16} />
              </a>
            </div>
            <div className="met-travel-grid">
              <a href="/guides/sossusvlei/" data-testid="card-home-guide-sossusvlei">
                <img src="/images/travel-guides/sossusvlei.jpg" alt="Dunes rise above the open desert at Sossusvlei" width={1280} height={853} loading="lazy" />
                <span>Namibia · desert</span>
                <strong>A first visit to Sossusvlei</strong>
              </a>
              <a href="/guides/alhambra/" data-testid="card-home-guide-alhambra">
                <img src="/images/travel-guides/alhambra.jpg" alt="The Alhambra palace complex above Granada" width={1280} height={854} loading="lazy" />
                <span>Granada · heritage</span>
                <strong>Plan your Alhambra visit</strong>
              </a>
              <a href="/guides/kinkaku-ji/" data-testid="card-home-guide-kinkakuji">
                <img src="/images/travel-guides/kinkaku-ji.jpg" alt="Kinkaku-ji reflected in a quiet pond" width={1280} height={1920} loading="lazy" />
                <span>Kyoto · culture</span>
                <strong>A thoughtful Kinkaku-ji visit</strong>
              </a>
            </div>
          </div>
        </section>

        <section className="met-download" id="download">
          <div className="met-home-wrap">
            <p className="met-eyebrow">Take the next step outside</p>
            <h2>Your next good day<br />is <em>out there.</em></h2>
            <p>
              Find Met on your app store. Then find a place, make a plan, and
              see where a shared interest takes you.
            </p>
            <AppLinks location="guest_section" />
          </div>
        </section>

        <section className="met-faq" id="questions">
          <div className="met-home-wrap met-faq-grid">
            <div>
              <p className="met-eyebrow">A few good questions</p>
              <h2>Before you<br /><em>head out.</em></h2>
              <p>The short version, with the important details intact.</p>
            </div>
            <div className="met-faq-list">
              {questions.map(({ question, answer }, index) => (
                <div className="met-faq-item" key={question}>
                  <button
                    type="button"
                    aria-expanded={openQuestion === index}
                    aria-controls={`met-faq-answer-${index}`}
                    data-testid={index === 4 ? "button-faq-register" : undefined}
                    onClick={() => setOpenQuestion(openQuestion === index ? null : index)}
                  >
                    {question}<ChevronDown size={18} />
                  </button>
                  {openQuestion === index && (
                    <div className="met-faq-answer" id={`met-faq-answer-${index}`}>
                      {answer}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="met-home-footer">
        <div className="met-home-wrap met-footer-grid">
          <div>
            <a href="#top" data-testid="link-footer-brand" aria-label="Met home"><Mark light /></a>
            <p>A little more connection, in the places we share.</p>
          </div>
          <nav aria-label="Footer navigation">
            <a href="#ways">Explore Met</a>
            <a href="#venues" data-testid="link-footer-venues">For venues</a>
            <a href="/venues" data-testid="link-footer-venue-info">Venue details</a>
            <a href="/guides/" data-testid="link-footer-travel-guides">Travel guides</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms" data-testid="link-footer-terms">Terms</a>
            <a href="mailto:metapp.contact@gmail.com" data-testid="link-footer-contact">Contact</a>
            <a href="#download" data-testid="link-footer-app">Download Met</a>
          </nav>
          <span className="met-footer-note">© {new Date().getFullYear()} Met · Plans, Hangouts & Events</span>
        </div>
      </footer>
    </div>
  );
}
