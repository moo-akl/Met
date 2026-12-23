import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Compass, Plus, ShieldCheck, X } from "lucide-react";

const genders = ["Woman", "Man", "Non-binary", "Another gender"];
const prompts = [
  "I’m hoping to meet someone who…",
  "A little about me",
  "My perfect day",
  "A small thing that makes me happy",
  "A green flag I look for",
  "Ask me about",
];
const ink = "#173f38";

export function IntentCompass() {
  const [step, setStep] = useState(0);
  const [birthday, setBirthday] = useState("");
  const [gender, setGender] = useState("");
  const [adult, setAdult] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const [interested, setInterested] = useState<string[]>([]);
  const [minAge, setMinAge] = useState(25);
  const [maxAge, setMaxAge] = useState(38);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [selectedPrompts, setSelectedPrompts] = useState<number[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  const chosenCount = selectedPrompts.length;

  const toggleInterest = (item: string) => setInterested((list) => list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const go = (direction: number) => {
    setNotice("");
    if (direction > 0 && step === 0) {
      const years = birthday ? (Date.now() - new Date(birthday).getTime()) / 31557600000 : 0;
      if (!birthday || !gender || years < 18 || !adult) {
        setNotice(!birthday ? "Add your birthday to continue." : years < 18 ? "You need to be 18 or older to use Dating." : !gender ? "Choose how you identify." : "Please confirm you’re at least 18.");
        return;
      }
    }
    if (direction > 0 && step === 1) {
      if (!interested.length) { setNotice("Choose at least one gender you’d like to meet."); return; }
      if (minAge > maxAge) { setNotice("Your age range needs to start at or below its end."); return; }
    }
    if (direction > 0 && step === 2) { setSaved(true); return; }
    setStep((current) => Math.max(0, Math.min(2, current + direction)));
  };

  return <main className="intent-shell">
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap');
      *{box-sizing:border-box} .intent-shell{--ink:${ink};--paper:#f7f7f1;--muted:#71817b;--line:#dfe6df;--lime:#c9ed76; width:100%;max-width:390px;height:844px;min-height:844px;margin:0 auto;background:var(--paper);color:var(--ink);font-family:'DM Sans',sans-serif;display:flex;flex-direction:column;overflow:hidden;position:relative;border-radius:28px;box-shadow:0 22px 70px #163f381c}
      .top{padding:22px 22px 14px;background:var(--paper);flex:none}.brandrow{display:flex;align-items:center;justify-content:space-between}.brand{font:800 19px Manrope,sans-serif;letter-spacing:-.8px;display:flex;align-items:center;gap:8px}.mark{width:29px;height:29px;border-radius:10px;background:var(--ink);color:var(--lime);display:grid;place-items:center}.step-label{font-size:11px;font-weight:700;letter-spacing:1.2px;color:#7a8982}.progress{display:flex;gap:5px;margin-top:19px}.progress span{height:4px;border-radius:9px;flex:1;background:#dfe6df;transition:background .25s}.progress span.on{background:var(--ink)}
      .scroll{flex:1;overflow:auto;padding:8px 22px 22px;scrollbar-width:none}.scroll::-webkit-scrollbar{display:none}.eyebrow{font-size:10px;letter-spacing:1.5px;font-weight:700;color:#75867e;text-transform:uppercase;margin:6px 0 11px}.heading{font:800 28px/1.12 Manrope,sans-serif;letter-spacing:-1.2px;margin:0 0 8px;max-width:310px}.intro{font-size:13px;line-height:1.5;color:#71817b;margin:0 0 20px;max-width:310px}.field-title{font-weight:700;font-size:13px;margin:19px 0 10px}.date-input{width:100%;height:48px;border:1px solid var(--line);border-radius:13px;background:#fffefa;padding:0 14px;font:600 14px 'DM Sans';color:var(--ink);outline:none}.date-input:focus,.bio:focus,.answer:focus{border-color:#77988a;box-shadow:0 0 0 3px #173f3810}.options{display:grid;grid-template-columns:1fr 1fr;gap:8px}.choice{height:43px;border:1px solid var(--line);background:#fffefa;border-radius:12px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:12px;font-weight:600;color:#294e45;cursor:pointer;transition:transform .16s,background .16s,border .16s}.choice:active{transform:scale(.98)}.choice.selected{background:#eaf1df;border-color:#9cb69a}.dotcheck{width:17px;height:17px;border:1px solid #cbd6ce;border-radius:50%;display:grid;place-items:center;color:white}.choice.selected .dotcheck{background:var(--ink);border-color:var(--ink)}
      .adult{margin-top:15px;padding:12px 13px;background:#eef2e9;border-radius:13px;display:flex;align-items:center;gap:10px;font-size:11px;line-height:1.4;color:#4e675e;cursor:pointer}.tick{width:18px;height:18px;flex:none;border-radius:5px;border:1px solid #a5b6a9;background:#fff;display:grid;place-items:center}.adult.checked .tick{background:var(--ink);border-color:var(--ink);color:white}.photo-row{display:flex;gap:9px}.photo{width:56px;height:62px;border-radius:13px;background:#e8ede4;border:1px solid #dbe4da;display:grid;place-items:center;position:relative;color:#678075;font-size:11px;font-weight:700}.photo.add{border:1px dashed #9eafa3;background:transparent;cursor:pointer}.photo button{position:absolute;right:-5px;top:-5px;width:19px;height:19px;border:0;border-radius:50%;background:var(--ink);color:#fff;display:grid;place-items:center;padding:0;cursor:pointer}.helper{font-size:10px;color:var(--muted);margin-top:7px}.bio{width:100%;min-height:75px;resize:none;border:1px solid var(--line);border-radius:13px;background:#fffefa;padding:12px;font:13px/1.5 'DM Sans';outline:none;color:var(--ink)}
      .pref-box{padding:15px;background:#fffefa;border:1px solid var(--line);border-radius:17px;margin-top:18px}.pref-label{font-size:12px;font-weight:700;margin-bottom:11px}.gender-list{display:flex;flex-wrap:wrap;gap:7px}.pill{border:1px solid var(--line);background:#fbfcf8;border-radius:999px;padding:9px 12px;font:600 11px 'DM Sans';color:#49645b;cursor:pointer}.pill.selected{background:var(--ink);color:#eff7df;border-color:var(--ink)}.range-title{display:flex;justify-content:space-between;align-items:center;margin:22px 0 14px}.range-title b{font-size:12px}.range-title span{font:700 13px Manrope;color:var(--ink)}.range-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.age-control{background:#f1f4ed;border-radius:13px;padding:10px 11px;display:flex;align-items:center;justify-content:space-between}.age-control small{display:block;font-size:9px;color:#77887f;margin-bottom:4px}.age-control strong{font:700 17px Manrope}.stepper{display:flex;gap:5px}.stepper button{width:26px;height:26px;border:1px solid #dce4dc;border-radius:8px;background:#fffefa;color:var(--ink);font-size:16px;cursor:pointer}
      .prompt-intro{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px}.count-badge{border-radius:99px;background:#e6eddf;color:#35564a;padding:7px 10px;font-size:10px;font-weight:700;white-space:nowrap}.featured{background:var(--ink);color:#f5f5e9;border-radius:19px;padding:16px;margin:0 0 14px;box-shadow:0 8px 18px #173f3815;animation:lift .24s ease-out}.feat-top{font-size:9px;letter-spacing:1.4px;color:#b8ccad;font-weight:700;text-transform:uppercase;display:flex;justify-content:space-between}.featured h3{font:700 17px/1.3 Manrope;margin:10px 0 12px;letter-spacing:-.4px}.answer{width:100%;height:94px;resize:none;border:1px solid #54736a;border-radius:12px;background:#214b42;color:#fffef4;padding:12px;font:13px/1.5 'DM Sans';outline:none}.answer::placeholder{color:#a3b7a9}.answer-foot{display:flex;justify-content:space-between;font-size:9px;color:#a9bcae;margin-top:8px}.prompt-list{display:grid;gap:8px}.prompt-option{background:#fffefa;border:1px solid var(--line);min-height:54px;border-radius:13px;padding:11px 12px;display:flex;align-items:center;gap:10px;cursor:pointer;text-align:left;color:var(--ink);transition:background .18s,border .18s,transform .18s}.prompt-option:active{transform:scale(.99)}.prompt-option.active{background:#edf2e7;border-color:#9aaf9c}.prompt-num{font:700 10px Manrope;color:#8b9b91;width:18px}.prompt-text{font-size:12px;line-height:1.3;font-weight:600;flex:1}.prompt-state{width:18px;height:18px;border-radius:50%;border:1px solid #cbd6ce;display:grid;place-items:center;color:#fff}.prompt-option.active .prompt-state{background:var(--ink);border-color:var(--ink)}.prompt-option.disabled{opacity:.48;cursor:not-allowed}.hint{font-size:10px;color:#7c8d84;margin:12px 2px 0;line-height:1.45}
      .notice{margin:0 22px 9px;background:#fff0e8;color:#8d4932;border-radius:11px;padding:10px 12px;font-size:11px;line-height:1.4;flex:none}.footer{padding:12px 22px calc(18px + env(safe-area-inset-bottom));background:linear-gradient(0deg,var(--paper) 83%,#f7f7f100);display:flex;gap:10px;flex:none}.back{width:48px;height:49px;border:1px solid var(--line);background:#fffefa;border-radius:14px;color:var(--ink);display:grid;place-items:center;cursor:pointer}.continue{height:49px;flex:1;border:0;border-radius:14px;background:var(--ink);color:#f5f7ed;font:700 13px Manrope;display:flex;align-items:center;justify-content:center;gap:10px;cursor:pointer;transition:transform .16s,background .16s}.continue:active{transform:scale(.985);background:#24584d}.saved-screen{height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:32px}.saved-mark{width:62px;height:62px;background:var(--ink);color:var(--lime);border-radius:21px;display:grid;place-items:center;margin-bottom:20px}.saved-screen h2{font:800 28px Manrope;margin:0 0 9px}.saved-screen p{color:var(--muted);font-size:13px;line-height:1.55;max-width:260px;margin:0 0 25px}.back-to-edit{background:transparent;border:1px solid var(--line);border-radius:12px;padding:11px 15px;color:var(--ink);font:600 12px 'DM Sans';cursor:pointer}@keyframes lift{from{opacity:.65;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
    `}</style>
    <header className="top">
      <div className="brandrow"><div className="brand"><span className="mark"><Compass size={17}/></span> met</div><span className="step-label">{saved ? "READY" : `STEP 0${step + 1} / 03`}</span></div>
      <div className="progress">{[0,1,2].map((n)=><span key={n} className={n<=step?"on":""}/>)}</div>
    </header>
    {saved ? <section className="saved-screen"><div className="saved-mark"><Check size={27}/></div><h2>Your profile is ready.</h2><p>You’ve set the direction. Your Dating profile stays separate from the rest of Met.</p><button className="back-to-edit" onClick={()=>setSaved(false)}>Review profile setup</button></section> : <>
      <section className="scroll" key={step}>
        {step===0 && <>
          <div className="eyebrow">Start with the essentials</div><h1 className="heading">Set your own direction.</h1><p className="intro">A few details help us make thoughtful introductions, not endless ones.</p>
          <div className="field-title">Your birthday</div><input className="date-input" type="date" value={birthday} onChange={e=>setBirthday(e.target.value)} aria-label="Your birthday"/>
          <div className="field-title">I identify as</div><div className="options">{genders.map(item=><button type="button" key={item} onClick={()=>setGender(item)} className={`choice ${gender===item?"selected":""}`}>{item}<span className="dotcheck">{gender===item&&<Check size={11}/>}</span></button>)}</div>
          <div onClick={()=>setAdult(!adult)} className={`adult ${adult?"checked":""}`} role="checkbox" aria-checked={adult}><span className="tick">{adult&&<Check size={12}/>}</span><ShieldCheck size={16}/><span>I confirm I’m at least 18 years old.</span></div>
          <div className="field-title">A photo, if you like <span style={{fontWeight:400,color:"#829188"}}>· optional</span></div>
          <div className="photo-row">{photos.map((p,i)=><div className="photo" key={p}>{p}<button onClick={()=>setPhotos(list=>list.filter((_,ix)=>ix!==i))} aria-label="Remove photo"><X size={12}/></button></div>)}{photos.length<3&&<button className="photo add" onClick={()=>setPhotos(list=>[...list,`Photo ${list.length+1}`])} aria-label="Add profile photo"><Plus size={18}/></button>}</div><div className="helper">Free profiles can add up to 3 photos. Plus and Pro have no photo limit.</div>
          <div className="field-title">Dating-only bio <span style={{fontWeight:400,color:"#829188"}}>· optional</span></div><textarea className="bio" maxLength={500} value={bio} onChange={e=>setBio(e.target.value.slice(0,500))} placeholder="A few words about what makes you, you…"/><div className="helper">Only shown on your Dating profile · {bio.length}/500</div>
        </>}
        {step===1 && <>
          <div className="eyebrow">Your discovery compass</div><h1 className="heading">Who are you open to meeting?</h1><p className="intro">You’re in control. Choose the people you’d like to discover.</p>
          <div className="pref-box"><div className="pref-label">I’d like to meet</div><div className="gender-list">{genders.map(item=><button key={item} className={`pill ${interested.includes(item)?"selected":""}`} onClick={()=>toggleInterest(item)}>{item}</button>)}</div>
            <div className="range-title"><b>Age range</b><span>{minAge} – {maxAge}</span></div><div className="range-row">{[["From",minAge,setMinAge],["To",maxAge,setMaxAge]].map(([label,value,setter]:any)=><div className="age-control" key={label}><div><small>{label}</small><strong>{value}</strong></div><div className="stepper"><button aria-label={`Decrease ${label.toLowerCase()} age`} onClick={()=>setter((v:number)=>label==="From"?Math.max(18,Math.min(v-1,maxAge)):Math.max(minAge,v-1))}>−</button><button aria-label={`Increase ${label.toLowerCase()} age`} onClick={()=>setter((v:number)=>label==="From"?Math.min(maxAge,v+1):Math.min(100,Math.max(minAge,v+1)))}>+</button></div></div>)}</div><div className="helper" style={{marginTop:11}}>From 18 to 100. Adjust any time.</div>
          </div>
          <div style={{marginTop:22,padding:"14px 15px",borderRadius:15,background:"#e9eee5",display:"flex",gap:11,alignItems:"flex-start"}}><ShieldCheck size={18} color={ink}/><div><b style={{fontSize:12}}>Discovery, on your terms.</b><div style={{fontSize:10,lineHeight:1.5,color:"#71817b",marginTop:4}}>Your preferences guide who appears. There’s no distance setting here.</div></div></div>
        </>}
        {step===2 && <>
          <div className="eyebrow">Your conversation starter</div><div className="prompt-intro"><div><h1 className="heading" style={{fontSize:27,marginBottom:7}}>Give the hello somewhere to go.</h1><p className="intro" style={{margin:0}}>Choose up to three. Answer in your own words.</p></div><span className="count-badge">{chosenCount} / 3</span></div>
          {active!==null && <div className="featured" key={active}><div className="feat-top"><span>Write your answer</span><span>OPTIONAL</span></div><h3>{prompts[active]}</h3><textarea className="answer" maxLength={240} value={answers[active]||""} onChange={e=>setAnswers(prev=>({...prev,[active]:e.target.value.slice(0,240)}))} placeholder="Example: someone curious about the world and kind to the waiter."/><div className="answer-foot"><span>Example only · make it sound like you</span><span>{(answers[active]||"").length} / 240</span></div></div>}
          <div className="prompt-list">{prompts.map((prompt,i)=>{const selected=selectedPrompts.includes(i);const answered=!!answers[i]?.trim();const full=chosenCount>=3&&!selected;return <button key={prompt} className={`prompt-option ${selected?"active":""} ${full?"disabled":""}`} onClick={()=>{if(selected){setSelectedPrompts(list=>list.filter(index=>index!==i));setAnswers(list=>{const next={...list};delete next[i];return next});setActive(active===i?null:active);}else if(!full){setSelectedPrompts(list=>[...list,i]);setActive(i);}}} aria-pressed={selected} aria-disabled={full}><span className="prompt-num">0{i+1}</span><span className="prompt-text">{prompt}</span><span className="prompt-state">{selected?<Check size={11}/>:answered?<Check size={11}/>:<Plus size={12}/>}</span></button>})}</div>
          <p className="hint">Tap a prompt to write or edit. Remove an answer to free up a spot; unanswered prompts aren’t added to your profile.</p>
        </>}
      </section>
      {notice&&<div className="notice" role="alert">{notice}</div>}
      <footer className="footer">{step>0?<button className="back" onClick={()=>go(-1)} aria-label="Go back"><ArrowLeft size={18}/></button>:null}<button className="continue" onClick={()=>go(1)}>{step===2?"Save profile":"Continue"}<ArrowRight size={17}/></button></footer>
    </>}
  </main>;
}
