import { useRef, useState } from "react";

type Gender = "Male" | "Female" | "Non-binary";

const genders: Gender[] = ["Male", "Female", "Non-binary"];
const promptOptions = [
  "I’m hoping to meet someone who…",
  "A little about me",
  "My perfect day",
  "A small thing that makes me happy",
  "A green flag I look for",
  "Ask me about",
];

const initialAnswers: Record<string, string> = {};
const previewAnswers: Record<string, string> = {
  "My perfect day": "A slow morning, strong coffee, then getting lost on a new street.",
  "A small thing that makes me happy": "When someone remembers the little detail I mentioned.",
};

export function StoryProfile({
  previewStep = 0,
  showPromptExamples = false,
}: {
  previewStep?: 0 | 1 | 2;
  showPromptExamples?: boolean;
}) {
  const [step, setStep] = useState<number>(previewStep);
  const [birthday, setBirthday] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [adult, setAdult] = useState(false);
  const [bio, setBio] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [meet, setMeet] = useState<Gender[]>([]);
  const [minAge, setMinAge] = useState(25);
  const [maxAge, setMaxAge] = useState(38);
  const [selectedPrompts, setSelectedPrompts] = useState<string[]>(
    showPromptExamples ? ["My perfect day", "A small thing that makes me happy"] : [],
  );
  const [answers, setAnswers] = useState<Record<string, string>>(
    showPromptExamples ? previewAnswers : initialAnswers,
  );
  const [savedPrompts, setSavedPrompts] = useState<string[]>(
    showPromptExamples ? ["My perfect day"] : [],
  );
  const [expandedPrompts, setExpandedPrompts] = useState<string[]>(
    showPromptExamples ? ["A small thing that makes me happy"] : [],
  );
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const toggle = <T extends string>(items: T[], value: T, update: (next: T[]) => void) => {
    update(items.includes(value) ? items.filter((item) => item !== value) : [...items, value]);
  };

  const handlePhoto = (file?: File) => {
    if (!file || photos.length >= 3) return;
    const reader = new FileReader();
    reader.onload = () => setPhotos((current) => [...current, String(reader.result)]);
    reader.readAsDataURL(file);
    if (inputRef.current) inputRef.current.value = "";
  };

  const goNext = () => {
    setNotice("");
    if (step === 0) {
      const age = birthday ? (new Date().getFullYear() - new Date(birthday).getFullYear()) : 0;
      const birthdayDate = birthday ? new Date(`${birthday}T12:00:00`) : null;
      const actualAge = birthdayDate ? Math.floor((Date.now() - birthdayDate.getTime()) / 31_557_600_000) : 0;
      if (!birthday || !gender) {
        setNotice("Add your birthday and choose how you identify to continue.");
        return;
      }
      if (actualAge < 18 || age < 18) {
        setNotice("Met is for adults 18 and over. Please check your birthday.");
        return;
      }
      if (!adult) {
        setNotice("Please confirm that you’re at least 18.");
        return;
      }
    }
    if (step === 1 && meet.length === 0) {
      setNotice("Choose at least one gender you’d like to meet.");
      return;
    }
    if (minAge > maxAge) {
      setNotice("Your age range needs to start at or below its end.");
      return;
    }
    if (step === 2 && selectedPrompts.some((prompt) => !savedPrompts.includes(prompt) || !answers[prompt]?.trim())) {
      setNotice("Save each answer or remove that question before finishing.");
      return;
    }
    if (step < 2) setStep((current) => current + 1);
    else setSaved(true);
  };

  const selectPrompt = (prompt: string) => {
    const selected = selectedPrompts.includes(prompt);
    if (selected) {
      setExpandedPrompts((current) =>
        current.includes(prompt)
          ? current.filter((item) => item !== prompt)
          : [...current, prompt],
      );
      setNotice("");
      return;
    }
    if (selectedPrompts.length >= 3) {
      setNotice("Three prompts is just right. Remove one to make room.");
      return;
    }
    setNotice("");
    setSelectedPrompts((current) => [...current, prompt]);
    setExpandedPrompts((current) => [...current, prompt]);
  };

  const savePromptAnswer = (prompt: string) => {
    if (!answers[prompt]?.trim()) {
      setNotice("Write an answer before saving this question.");
      return;
    }
    setSavedPrompts((current) => current.includes(prompt) ? current : [...current, prompt]);
    setExpandedPrompts((current) => current.filter((item) => item !== prompt));
    setNotice("");
  };

  const removePrompt = (prompt: string) => {
    setSelectedPrompts((current) => current.filter((item) => item !== prompt));
    setSavedPrompts((current) => current.filter((item) => item !== prompt));
    setAnswers((current) => {
      const next = { ...current };
      delete next[prompt];
      return next;
    });
    setExpandedPrompts((current) => current.filter((item) => item !== prompt));
    setNotice("");
  };

  const progress = ((step + 1) / 3) * 100;

  return (
    <main className="story-shell">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Instrument+Serif:ital@0;1&display=swap');
        * { box-sizing: border-box; }
        .story-shell { --ink:#302c29; --muted:#81766d; --line:#e8dfd4; --paper:#faf7f1; --card:#fffdf9; --plum:#70495c; --plum-soft:#f3e9ec; --clay:#c78268; position:relative; width:100%; max-width:390px; height:844px; margin:0 auto; overflow:hidden; color:var(--ink); background:var(--paper); font-family:'DM Sans',sans-serif; display:flex; flex-direction:column; box-shadow:0 18px 70px rgba(61,44,37,.12); }
        .story-shell:before { content:""; pointer-events:none; position:absolute; inset:0; z-index:0; opacity:.17; background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.14'/%3E%3C/svg%3E"); }
        .story-shell > * { position:relative; z-index:1; }
        .story-top { padding:22px 24px 0; flex:none; }
        .brand-row { height:28px; display:flex; align-items:center; justify-content:space-between; }
        .wordmark { font-family:'Instrument Serif',serif; font-size:29px; letter-spacing:-1.2px; color:var(--plum); line-height:1; }
        .quiet-tag { font-size:10px; color:var(--muted); letter-spacing:.14em; text-transform:uppercase; font-weight:700; }
        .progress-row { margin-top:20px; display:flex; align-items:center; gap:11px; }
        .progress-track { height:3px; border-radius:9px; background:#e9e0d8; flex:1; overflow:hidden; }
        .progress-fill { height:100%; background:var(--clay); border-radius:inherit; transition:width .35s ease; }
        .step-indicator { color:var(--muted); font-size:11px; letter-spacing:.04em; min-width:43px; text-align:right; }
        .story-scroll { overflow:auto; flex:1; padding:21px 24px 16px; scrollbar-width:none; }
        .story-scroll::-webkit-scrollbar { display:none; }
        .step-kicker { font-size:10px; letter-spacing:.16em; text-transform:uppercase; color:var(--clay); font-weight:700; margin:0 0 8px; }
        .story-title { font-family:'Instrument Serif',serif; font-weight:400; font-size:35px; line-height:1.05; letter-spacing:-.5px; margin:0; color:var(--ink); }
        .story-sub { color:var(--muted); font-size:13px; line-height:1.5; margin:9px 0 20px; max-width:300px; }
        .field-label { display:block; font-size:12px; font-weight:700; letter-spacing:.02em; margin-bottom:9px; }
        .field { width:100%; border:1px solid var(--line); background:var(--card); border-radius:13px; color:var(--ink); padding:13px 14px; font:500 14px 'DM Sans',sans-serif; outline:none; transition:border-color .2s, box-shadow .2s; }
        .field:focus { border-color:var(--clay); box-shadow:0 0 0 3px rgba(199,130,104,.12); }
        .field::placeholder { color:#b2a69c; }
        .form-block { margin-bottom:17px; }
        .gender-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .choice { border:1px solid var(--line); border-radius:12px; padding:11px 12px; background:var(--card); color:#574f49; font:500 12px 'DM Sans',sans-serif; text-align:left; min-height:42px; cursor:pointer; transition:transform .15s,border-color .2s,background .2s; }
        .choice:active { transform:scale(.98); }
        .choice.selected { border-color:var(--plum); background:var(--plum-soft); color:var(--plum); font-weight:700; }
        .adult-check { border:1px solid var(--line); background:#f5efe7; display:flex; gap:10px; align-items:flex-start; border-radius:12px; padding:12px; cursor:pointer; margin:15px 0 17px; }
        .check-box { width:17px; height:17px; border:1px solid #c6b8ab; border-radius:5px; flex:none; display:grid; place-items:center; color:white; background:transparent; font-size:11px; margin-top:1px; }
        .adult-check.checked .check-box { background:var(--plum); border-color:var(--plum); }
        .adult-copy { font-size:11px; line-height:1.4; color:#655c54; }
        .adult-copy strong { display:block; font-size:12px; color:var(--ink); margin-bottom:2px; }
        .photo-heading { display:flex; justify-content:space-between; align-items:center; }
        .photo-count { font-size:10px; color:var(--muted); }
        .photo-row { display:flex; gap:8px; }
        .photo-tile { position:relative; width:60px; height:67px; border-radius:11px; overflow:hidden; border:1px solid var(--line); background:#eee4d8; }
        .photo-tile img { width:100%; height:100%; object-fit:cover; }
        .photo-remove { position:absolute; top:3px; right:3px; width:18px; height:18px; border:0; border-radius:50%; background:rgba(48,44,41,.72); color:white; font-size:13px; cursor:pointer; line-height:1; }
        .photo-add { width:60px; height:67px; border-radius:11px; border:1px dashed #cbb9a8; background:#f4eee6; color:var(--plum); display:grid; place-items:center; font-size:23px; cursor:pointer; }
        .photo-note { font-size:10px; color:var(--muted); margin:7px 0 0; }
        .bio-area { min-height:67px; resize:vertical; line-height:1.45; }
        .age-panel { border:1px solid var(--line); background:var(--card); border-radius:16px; padding:15px; margin-top:20px; }
        .age-title-row { display:flex; justify-content:space-between; align-items:baseline; }
        .age-value { font-family:'Instrument Serif',serif; color:var(--plum); font-size:24px; }
        .age-controls { display:flex; gap:10px; margin-top:13px; }
        .age-control { flex:1; background:#f7f1e9; border-radius:12px; padding:11px 10px; display:flex; justify-content:space-between; align-items:center; }
        .age-control small { color:var(--muted); font-size:10px; display:block; }
        .age-control strong { font-size:17px; font-weight:600; }
        .stepper { width:27px; height:27px; border:1px solid #e3d7ca; border-radius:9px; background:var(--card); color:var(--plum); font-size:17px; cursor:pointer; line-height:1; }
        .prompt-intro { border-left:2px solid var(--clay); padding:2px 0 2px 12px; margin:19px 0 17px; color:var(--muted); font-size:12px; line-height:1.45; }
        .prompt-count { color:var(--plum); font-size:11px; font-weight:700; letter-spacing:.04em; }
        .prompt-list { display:grid; gap:9px; }
        .prompt-card { overflow:hidden; border:1px solid var(--line); border-radius:15px; background:var(--card); transition:border-color .2s,background .2s; }
        .prompt-card.active { border-color:var(--plum); background:var(--plum-soft); }
        .prompt-card.selected:not(.active) { border-color:#dcc8d0; background:#fbf6f7; }
        .prompt-row { width:100%; min-height:58px; border:0; background:transparent; padding:12px; display:flex; gap:10px; align-items:center; color:var(--ink); text-align:left; cursor:pointer; }
        .prompt-row:active { transform:scale(.99); }
        .prompt-mark { width:19px; height:19px; border-radius:50%; border:1px solid #cbbdb0; display:grid; place-items:center; flex:none; color:white; font-size:10px; }
        .prompt-mark.selected { border-color:var(--plum); background:var(--plum); }
        .prompt-text { font-family:'Instrument Serif',serif; font-size:17px; line-height:1.12; flex:1; }
        .prompt-status { font-size:8px; color:var(--muted); min-width:62px; text-align:right; }
        .answer-paper { padding:12px; border-top:1px solid rgba(112,73,92,.15); background:rgba(255,253,249,.72); animation:paper-in .25s ease both; }
        @keyframes paper-in { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
        .example-label { color:var(--clay); font-size:9px; font-weight:800; letter-spacing:.12em; margin:0 0 8px; }
        .answer-label { display:block; margin:0 0 7px; color:var(--muted); font-size:10px; font-weight:700; }
        .answer-area { min-height:75px; background:#fffdf9; resize:vertical; }
        .answer-foot { display:flex; justify-content:space-between; margin-top:8px; align-items:center; gap:8px; }
        .answer-tip { font-size:10px; color:var(--muted); }
        .char-count { font-size:10px; color:var(--muted); }
        .answer-actions { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:10px; }
        .answer-save-btn { border:0; border-radius:10px; background:var(--plum); color:#fffaf5; padding:9px 13px; font:700 11px 'DM Sans',sans-serif; cursor:pointer; }
        .answer-remove-btn { border:0; background:transparent; color:var(--muted); padding:8px 3px; font:600 10px 'DM Sans',sans-serif; cursor:pointer; text-decoration:underline; text-underline-offset:3px; }
        .notice { background:#f5e6df; border:1px solid #ebd0c4; color:#774e42; font-size:11px; padding:10px 12px; margin:0 24px 9px; border-radius:11px; flex:none; line-height:1.4; }
        .story-footer { flex:none; padding:11px 24px 21px; background:linear-gradient(0deg,var(--paper) 83%,rgba(250,247,241,0)); display:flex; gap:10px; align-items:center; }
        .back-btn { height:48px; width:98px; border:1px solid var(--line); border-radius:14px; background:transparent; color:var(--ink); font:600 12px 'DM Sans',sans-serif; cursor:pointer; }
        .back-btn:disabled { visibility:hidden; }
        .next-btn { flex:1; height:48px; border:0; border-radius:14px; background:var(--plum); color:#fffaf5; font:700 13px 'DM Sans',sans-serif; letter-spacing:.02em; display:flex; justify-content:center; gap:10px; align-items:center; cursor:pointer; box-shadow:0 7px 16px rgba(112,73,92,.19); transition:transform .15s,background .2s; }
        .next-btn:active { transform:translateY(1px) scale(.99); background:#603c4e; }
        .next-arrow { font-size:17px; font-weight:400; }
        .saved-state { text-align:center; padding:58px 10px; }
        .saved-mark { width:52px; height:52px; border-radius:50%; background:var(--plum-soft); color:var(--plum); margin:0 auto 19px; display:grid; place-items:center; font-size:21px; }
        @media (max-height:760px) { .story-top { padding-top:14px; } .story-scroll { padding-top:15px; } .story-title { font-size:31px; } .form-block { margin-bottom:13px; } }
      `}</style>

      <header className="story-top">
        <div className="brand-row">
          <div className="wordmark">met</div>
          <div className="quiet-tag">A little more you</div>
        </div>
        <div className="progress-row" aria-label={`Step ${step + 1} of 3`}>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
          <div className="step-indicator">0{step + 1} <span style={{ opacity: 0.55 }}>/ 03</span></div>
        </div>
      </header>

      <section className="story-scroll" key={step}>
        {saved ? (
          <div className="saved-state">
            <div className="saved-mark">✓</div>
            <p className="step-kicker">Your introduction</p>
            <h1 className="story-title">A lovely place<br />to begin.</h1>
            <p className="story-sub" style={{ margin: "14px auto 26px" }}>Your Dating profile is ready. You can always come back and make it more you.</p>
            <button className="choice selected" style={{ textAlign: "center", width: "100%" }} onClick={() => { setSaved(false); setStep(0); }}>Take another look</button>
          </div>
        ) : (
          <>
            {step === 0 && <>
              <p className="step-kicker">01 — The introduction</p>
              <h1 className="story-title">Start with<br />the real you.</h1>
              <p className="story-sub">A few details help make this space feel like yours.</p>

              <div className="form-block">
                <label className="field-label" htmlFor="birthday">Your birthday</label>
                <input id="birthday" className="field" type="date" value={birthday} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setBirthday(event.target.value)} />
              </div>
              <div className="form-block">
                <span className="field-label">I identify as</span>
                <div className="gender-grid">
                  {genders.map((option) => <button key={option} className={`choice ${gender === option ? "selected" : ""}`} onClick={() => setGender(option)} aria-pressed={gender === option}>{option}</button>)}
                </div>
              </div>
              <button type="button" className={`adult-check ${adult ? "checked" : ""}`} onClick={() => setAdult(!adult)} aria-pressed={adult}>
                <span className="check-box">{adult ? "✓" : ""}</span>
                <span className="adult-copy"><strong>A note before we begin</strong>I confirm I’m 18 or older and understand this is an adults-only space.</span>
              </button>
              <div className="form-block">
                <div className="photo-heading"><span className="field-label" style={{ marginBottom: 8 }}>A few photos <span style={{ color: "var(--muted)", fontWeight: 400 }}>· optional</span></span><span className="photo-count">{photos.length} / 3</span></div>
                <div className="photo-row">
                  {photos.map((photo, index) => <div className="photo-tile" key={`${photo.slice(0, 20)}-${index}`}><img src={photo} alt={`Profile upload ${index + 1}`} /><button className="photo-remove" aria-label="Remove photo" onClick={() => setPhotos((current) => current.filter((_, i) => i !== index))}>×</button></div>)}
                  {photos.length < 3 && <button className="photo-add" onClick={() => inputRef.current?.click()} aria-label="Add a profile photo">+</button>}
                </div>
                <input ref={inputRef} type="file" accept="image/*" hidden onChange={(event) => handlePhoto(event.target.files?.[0])} />
                <p className="photo-note">Free profiles can add up to 3 photos. Plus and Pro have no photo limit.</p>
              </div>
              <div className="form-block" style={{ marginBottom: 2 }}>
                <label className="field-label" htmlFor="bio">Bio <span style={{ color: "var(--muted)", fontWeight: 400 }}>· optional</span></label>
                <textarea id="bio" className="field bio-area" maxLength={500} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="A sentence or two in your own words…" />
                <div className="photo-count" style={{ textAlign: "right", marginTop: 4 }}>{bio.length} / 500</div>
              </div>
            </>}

            {step === 1 && <>
              <p className="step-kicker">02 — The kind of connection</p>
              <h1 className="story-title">Who might<br />feel like home?</h1>
              <p className="story-sub">You’re in control of who you come across. Choose everyone you’d be open to meeting.</p>
              <div className="form-block">
                <span className="field-label">I’d like to meet</span>
                <div className="gender-grid">
                  {genders.map((option) => <button key={option} className={`choice ${meet.includes(option) ? "selected" : ""}`} onClick={() => toggle(meet, option, setMeet)} aria-pressed={meet.includes(option)}>{option}</button>)}
                </div>
              </div>
              <div className="age-panel">
                <div className="age-title-row"><span className="field-label" style={{ margin: 0 }}>An age range that feels right</span><span className="age-value">{minAge}–{maxAge}</span></div>
                <div className="age-controls">
                  <div className="age-control"><div><small>From</small><strong>{minAge}</strong></div><div style={{ display: "flex", gap: 5 }}><button className="stepper" onClick={() => setMinAge((value) => Math.max(18, value - 1))} aria-label="Lower minimum age">−</button><button className="stepper" onClick={() => setMinAge((value) => Math.min(maxAge, value + 1))} aria-label="Raise minimum age">+</button></div></div>
                  <div className="age-control"><div><small>To</small><strong>{maxAge}</strong></div><div style={{ display: "flex", gap: 5 }}><button className="stepper" onClick={() => setMaxAge((value) => Math.max(minAge, value - 1))} aria-label="Lower maximum age">−</button><button className="stepper" onClick={() => setMaxAge((value) => Math.min(100, value + 1))} aria-label="Raise maximum age">+</button></div></div>
                </div>
              </div>
              <p className="photo-note" style={{ marginTop: 13 }}>Your preferences are yours. You can change them any time.</p>
            </>}

            {step === 2 && <>
              <p className="step-kicker">03 — A little more you</p>
              <h1 className="story-title">Leave a little<br />something to ask.</h1>
              <p className="story-sub">Choose up to three conversation starters. Write and save each answer beneath its question.</p>
              <div className="prompt-intro">Think of these as conversation starters, not questions to get right.</div>
              <div className="photo-heading" style={{ marginBottom: 10 }}><span className="field-label" style={{ margin: 0 }}>Choose what feels like you</span><span className="prompt-count">{selectedPrompts.length} / 3</span></div>
              <div className="prompt-list">
                {[...selectedPrompts, ...promptOptions.filter((prompt) => !selectedPrompts.includes(prompt))].map((prompt) => {
                  const selected = selectedPrompts.includes(prompt);
                  const answered = savedPrompts.includes(prompt) && Boolean(answers[prompt]?.trim());
                  const expanded = selected && expandedPrompts.includes(prompt);
                  return <div key={prompt} className={`prompt-card ${expanded ? "active" : ""} ${selected ? "selected" : ""}`}>
                    <button
                      type="button"
                      className="prompt-row"
                      onClick={() => selectPrompt(prompt)}
                      aria-pressed={selected}
                      aria-expanded={expanded}
                      aria-label={`${prompt}${!selected ? ", choose question" : expanded ? ", collapse answer" : answered ? ", expand saved answer" : ", expand answer"}`}
                    >
                      <span className={`prompt-mark ${selected ? "selected" : ""}`}>{selected ? "✓" : ""}</span>
                      <span className="prompt-text">{prompt}</span>
                      <span className="prompt-status">{!selected ? "Choose +" : expanded ? "Close −" : answered ? "Saved · open" : "Draft · open"}</span>
                    </button>
                    {expanded && <div className="answer-paper">
                      {showPromptExamples && <p className="example-label">SAMPLE ANSWER · EDIT TO MAKE IT YOURS</p>}
                      <label className="answer-label" htmlFor={`answer-${promptOptions.indexOf(prompt)}`}>Your answer</label>
                      <textarea
                        id={`answer-${promptOptions.indexOf(prompt)}`}
                        className="field answer-area"
                        maxLength={240}
                        value={answers[prompt] ?? ""}
                        onChange={(event) => {
                          setAnswers((current) => ({ ...current, [prompt]: event.target.value.slice(0, 240) }));
                          setSavedPrompts((current) => current.filter((item) => item !== prompt));
                          setNotice("");
                        }}
                        placeholder="Write it the way you’d say it out loud…"
                      />
                      <div className="answer-foot">
                        <span className="answer-tip">{showPromptExamples ? "An example to edit in your own voice." : "Keep it short and in your own voice."}</span>
                        <span className="char-count">{(answers[prompt] ?? "").length} / 240</span>
                      </div>
                      <div className="answer-actions">
                        <button type="button" className="answer-remove-btn" onClick={() => removePrompt(prompt)}>Remove question</button>
                        <button type="button" className="answer-save-btn" onClick={() => savePromptAnswer(prompt)}>
                          {savedPrompts.includes(prompt) ? "Save changes" : "Save answer"}
                        </button>
                      </div>
                    </div>}
                  </div>;
                })}
              </div>
              {selectedPrompts.length > 0 && <p className="photo-note" style={{ marginTop: 12 }}>Each answer stays beneath its question. Save the answer before moving on.</p>}
            </>}
          </>
        )}
      </section>

      {notice && !saved && <div className="notice" role="alert">{notice}</div>}
      <footer className="story-footer">
        <button className="back-btn" disabled={step === 0 || saved} onClick={() => { setNotice(""); setSaved(false); setStep((current) => Math.max(0, current - 1)); }}>← &nbsp; Back</button>
        <button className="next-btn" onClick={saved ? () => { setSaved(false); setStep(0); } : goNext}>
          {saved ? "Done" : step === 2 ? "Save my introduction" : "Continue"}
          <span className="next-arrow">{step === 2 || saved ? "✓" : "→"}</span>
        </button>
      </footer>
    </main>
  );
}
