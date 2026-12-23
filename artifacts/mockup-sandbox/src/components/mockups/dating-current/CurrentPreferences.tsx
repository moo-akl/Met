import { useState } from "react";
import { Check, ChevronLeft, Minus, Plus, X } from "lucide-react";
import "./_group.css";

export function CurrentPreferences() {
  const [genders, setGenders] = useState(["Woman"]);
  const [minAge, setMinAge] = useState(24);
  const [maxAge, setMaxAge] = useState(36);
  const toggle = (gender: string) =>
    setGenders((current) =>
      current.includes(gender)
        ? current.filter((item) => item !== gender)
        : [...current, gender],
    );

  return (
    <main className="dating-current preferences-screen">
      <header className="preferences-header">
        <button aria-label="Cancel and go back"><X size={20} /></button>
        <h1>Preferences</h1>
        <span aria-hidden="true" />
      </header>

      <section className="preferences-content">
        <p className="eyebrow">02 / DISCOVERY</p>
        <h2>Who feels like your people?</h2>

        <div className="preferences-panel">
          <label>Show me</label>
          <p className="helper">Choose one or more.</p>
          <div className="gender-options">
            {["Woman", "Man", "Non-binary"].map((gender) => {
              const selected = genders.includes(gender);
              return (
                <button
                  className={`choice-chip ${selected ? "selected" : ""}`}
                  key={gender}
                  onClick={() => toggle(gender)}
                  aria-pressed={selected}
                >
                  {selected ? <Check size={14} /> : null}
                  {gender}
                </button>
              );
            })}
          </div>

          <div className="range-heading">
            <label>Age range · {minAge}–{maxAge}</label>
            <strong>{minAge}–{maxAge}</strong>
          </div>
          <div className="age-steppers">
            <AgeStepper title="From" value={minAge} onChange={setMinAge} min={18} max={maxAge} />
            <AgeStepper title="To" value={maxAge} onChange={setMaxAge} min={minAge} max={100} />
          </div>
        </div>
      </section>

      <footer className="preferences-footer">
        <button className="cancel-button"><ChevronLeft size={17} /> Cancel</button>
        <button className="save-button">Save <Check size={17} /></button>
      </footer>

      <style>{`
        .preferences-screen {
          width:100%; max-width:390px; height:844px; min-height:844px; margin:0 auto;
          display:flex; flex-direction:column; overflow:hidden; position:relative;
          color:var(--met-ink); background:var(--met-bg); font-family:var(--met-font);
        }
        .preferences-header {
          min-height:64px; flex:none; display:grid; grid-template-columns:40px 1fr 40px;
          align-items:center; padding:0 20px; border-bottom:1px solid var(--met-line);
        }
        .preferences-header button { width:40px; height:40px; display:grid; place-items:center; color:var(--met-ink); border:0; background:transparent; }
        .preferences-header h1 { text-align:center; font-size:16px; letter-spacing:-.2px; margin:0; font-weight:700; }
        .preferences-content { flex:1; overflow:auto; padding:34px 20px 20px; }
        .eyebrow { margin:0 0 9px; color:var(--met-green); font-size:10px; font-weight:800; letter-spacing:1.5px; }
        .preferences-content h2 { margin:0 0 22px; max-width:320px; font-size:29px; line-height:35px; letter-spacing:-.8px; font-weight:700; }
        .preferences-panel { padding:18px; border:1px solid var(--met-line); border-radius:22px; background:var(--met-card); }
        .preferences-panel label { color:var(--met-ink); font-size:14px; font-weight:700; letter-spacing:-.15px; }
        .helper { margin:5px 0 0; color:var(--met-muted); font-size:12px; line-height:17px; }
        .gender-options { display:flex; flex-wrap:wrap; gap:9px; margin-top:11px; }
        .choice-chip {
          min-height:40px; display:flex; align-items:center; gap:6px; padding:0 13px;
          border:1px solid var(--met-line); border-radius:22px; background:var(--met-input);
          color:var(--met-muted); font:600 13px var(--met-font); cursor:pointer;
        }
        .choice-chip.selected { border-color:var(--met-green); background:var(--met-green-soft); color:var(--met-ink); }
        .range-heading { display:flex; justify-content:space-between; align-items:center; margin-top:24px; gap:8px; }
        .range-heading strong { color:var(--met-green); font-size:14px; font-weight:800; }
        .age-steppers { display:flex; gap:10px; margin-top:11px; }
        .age-stepper { flex:1; border:1px solid var(--met-line); border-radius:15px; background:var(--met-input); padding:11px; }
        .age-stepper-title { display:block; color:var(--met-muted); font-size:11px; font-weight:600; margin-bottom:9px; }
        .age-control { display:flex; justify-content:space-between; align-items:center; }
        .age-control button { width:31px; height:31px; border:1px solid var(--met-line); border-radius:10px; display:grid; place-items:center; background:transparent; color:var(--met-ink); }
        .age-control strong { font-size:20px; font-variant-numeric:tabular-nums; }
        .preferences-footer {
          flex:none; display:flex; align-items:center; gap:10px; padding:14px 20px 24px;
          background:var(--met-bg); border-top:1px solid rgba(223,228,216,.7);
        }
        .cancel-button,.save-button {
          min-height:52px; display:flex; align-items:center; justify-content:center; gap:8px;
          border-radius:16px; padding:0 15px; font:700 14px var(--met-font);
        }
        .cancel-button { border:1px solid var(--met-line); color:var(--met-ink); background:transparent; }
        .save-button { flex:1; border:0; color:var(--met-ink); background:var(--met-green); font-weight:800; }
        @media (max-height:740px) {
          .preferences-screen { height:780px; min-height:780px; }
          .preferences-content { padding-top:22px; }
          .preferences-content h2 { margin-bottom:16px; }
        }
      `}</style>
    </main>
  );
}

function AgeStepper({
  title,
  value,
  onChange,
  min,
  max,
}: {
  title: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
}) {
  return (
    <div className="age-stepper">
      <span className="age-stepper-title">{title}</span>
      <div className="age-control">
        <button aria-label={`Decrease ${title.toLowerCase()} age`} onClick={() => onChange(Math.max(min, value - 1))}><Minus size={15} /></button>
        <strong>{value}</strong>
        <button aria-label={`Increase ${title.toLowerCase()} age`} onClick={() => onChange(Math.min(max, value + 1))}><Plus size={15} /></button>
      </div>
    </div>
  );
}
