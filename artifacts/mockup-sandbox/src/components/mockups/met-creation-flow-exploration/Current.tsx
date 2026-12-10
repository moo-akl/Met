import "./_group.css";

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  if (name === "arrow") return <svg {...common}><path d="m15 18-6-6 6-6M9 12h12" /></svg>;
  if (name === "users") return <svg {...common}><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6" /></svg>;
  if (name === "pin") return <svg {...common}><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  if (name === "check") return <svg {...common}><path d="m5 12 4 4L19 6" /><circle cx="12" cy="12" r="9" /></svg>;
  if (name === "calendar") return <svg {...common}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg>;
  if (name === "image") return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></svg>;
  if (name === "message") return <svg {...common}><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8Z" /></svg>;
  if (name === "eye") return <svg {...common}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>;
  if (name === "plus") return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
  return null;
}

function NoteStyleOptions() {
  return (
    <>
      <div className="mc-options">
        <div className="mc-option selected"><span>Classic</span></div>
        <div className="mc-option"><span className="handwritten">Handwritten</span></div>
        <div className="mc-option"><span className="serif">Serif</span></div>
      </div>
      <div className="mc-option-label">Text color</div>
      <div className="mc-options">
        <div className="mc-option selected"><i className="swatch ink" />Ink</div>
        <div className="mc-option"><i className="swatch forest" />Forest</div>
        <div className="mc-option"><i className="swatch soft" />Soft</div>
      </div>
      <div className="mc-option-label">Card</div>
      <div className="mc-options mc-card-options">
        <div className="mc-option selected"><i className="card-swatch paper" />Paper</div>
        <div className="mc-option"><i className="card-swatch garden" />Garden</div>
        <div className="mc-option"><i className="card-swatch postcard" />Postcard</div>
        <div className="mc-option"><i className="card-swatch guestbook" />Guestbook</div>
      </div>
    </>
  );
}

export function Current() {
  return (
    <main className="met-current">
      <header className="mc-header">
        <button className="mc-back" aria-label="Back"><Icon name="arrow" size={22} /></button>
        <div className="mc-header-title">Create Hangout</div>
        <span className="mc-header-spacer" />
      </header>

      <div className="mc-scroll">
        <div className="mc-form">
          <div className="mc-quota">1 activity used this month</div>

          <label className="mc-label" htmlFor="mc-title">Hangout name</label>
          <input id="mc-title" className="mc-input" readOnly value="Sunday at the gardens" />

          <div className="mc-photo-section">
            <div className="mc-photo-heading">
              <span className="mc-label">Event photos</span>
              <span className="mc-count">0/10 · Removed 12 hours after the event ends</span>
            </div>
            <div className="mc-photo-grid">
              <button className="mc-add-photo" aria-label="Add photos">
                <Icon name="plus" size={20} />
                <span>Add photos</span>
              </button>
            </div>
          </div>

          <div className="mc-plan-intro">
            <Icon name="users" size={18} />
            <div>
              <div className="mc-plan-title">Post a public hangout, choose a time and place, and review requests to join.</div>
              <div className="mc-helper">This hangout is public. People can request to join, and you decide who is accepted.</div>
            </div>
          </div>

          <label className="mc-label" htmlFor="mc-description">Description</label>
          <textarea id="mc-description" className="mc-input mc-multiline" readOnly value="A relaxed afternoon wandering through the gardens, then coffee nearby if we're up for it." />

          <section className="mc-welcome">
            <div className="mc-label-row">
              <label className="mc-label" htmlFor="mc-welcome">Welcome note</label>
              <span className="mc-counter">38/300</span>
            </div>
            <p className="mc-helper">Shown privately to each person after they join.</p>
            <textarea id="mc-welcome" className="mc-input mc-welcome-input" readOnly value="Looking forward to exploring together!" />
            <div className="mc-group-heading">Note style</div>
            <div className="mc-option-label">Font</div>
            <NoteStyleOptions />
            <div className="mc-preview">
              <div className="mc-preview-label"><Icon name="eye" size={14} />Preview</div>
              <div className="mc-note-card">
                <div className="mc-note-heading"><span className="mc-note-icon"><Icon name="message" size={18} /></span><strong>A note from your host</strong></div>
                <p>Looking forward to exploring together!</p>
                <div className="mc-note-dismiss">Got it</div>
              </div>
            </div>
            <button className="mc-clear-note"><span>⊗</span>Clear note</button>
          </section>

          <label className="mc-label" htmlFor="mc-location">Location</label>
          <input id="mc-location" className="mc-input" readOnly value="The Butchart Gardens, Brentwood Bay, BC, Canada" />
          <div className="mc-selected-location">
            <Icon name="check" size={15} />
              <span>The Butchart Gardens</span>
          </div>

          <div className="mc-date-field">
            <div className="mc-date-label">Starts <b>*</b></div>
            <div className="mc-date-row">
              <Icon name="calendar" size={16} />
              <span>Tomorrow&nbsp;&nbsp; 7:00 PM</span>
              <span className="mc-chevron">›</span>
            </div>
          </div>

          <button className="mc-submit">Create hangout</button>
        </div>
      </div>
    </main>
  );
}
