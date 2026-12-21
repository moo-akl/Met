import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { PhoneShell, SceneWrap } from '../FilmPrimitives';

export function QuickDraftApply() {
  const [beat, setBeat] = useState(0);
  useSceneTimer([
    { time: 500, callback: () => setBeat(1) },
    { time: 1350, callback: () => setBeat(2) },
    { time: 2450, callback: () => setBeat(3) },
    { time: 3650, callback: () => setBeat(4) },
    { time: 5050, callback: () => setBeat(5) },
  ]);
  return (
    <SceneWrap exit="scale">
      <div className="absolute inset-x-[7%] top-[3.5%] z-10 flex items-center justify-between text-[#173b2d]">
        <div className="flex items-center gap-[1.8vmin]">
          <img src={`${import.meta.env.BASE_URL}images/met-app-icon.png`} alt="" className="h-[6vmin] w-[6vmin] rounded-[1.8vmin]" />
          <span className="text-[2.8vmin] font-extrabold tracking-[-.06em]">met</span>
        </div>
        <span className="text-[1.9vmin] font-extrabold uppercase tracking-[.13em] text-[#647668]">Quick Draft · 03 / 03</span>
      </div>
      <PhoneShell className="absolute left-[6%] top-[12%] h-[83%] w-[88%]">
        <div className="flex h-full flex-col px-[7%] pb-[7%] pt-[12%]">
          <div className="flex items-center justify-between border-b border-[#e6e1d5] pb-[3.5vmin]">
            <div>
              <div className="text-[2.05vmin] font-bold uppercase tracking-[.14em] text-[#7b897b]">Edit your plan</div>
              <div className="mt-[.7vmin] text-[3.7vmin] font-extrabold tracking-[-.04em]">Coffee</div>
            </div>
            <div className="rounded-full bg-[#e5f3df] px-[2.7vmin] py-[1.3vmin] text-[1.9vmin] font-extrabold text-[#287536]">Draft</div>
          </div>
          <div className="mt-[3.5vmin] rounded-[3vmin] border border-[#e4e0d4] bg-white/75 px-[3.5vmin] py-[2.8vmin]">
            <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#7b897b]">Starts</div>
            <div className="mt-[.7vmin] text-[3.25vmin] font-bold">Tomorrow · 9:00 PM</div>
          </div>
          <motion.div className="relative mt-[2.2vmin] rounded-[3vmin] border border-[#bde8b8] bg-[#edf7e8] px-[3.5vmin] py-[2.8vmin]" animate={beat >= 2 ? { scale: [1, 1.018, 1] } : { scale: 1 }} transition={{ duration: .46 }}>
            <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#718473]">Location text</div>
            <div className="mt-[.7vmin] pr-[7vmin] text-[3.25vmin] font-bold">{beat >= 1 ? 'Sunroom Cafe' : 'Add a place'}</div>
            {beat >= 2 && <motion.span className="absolute right-[3.5vmin] top-1/2 -translate-y-1/2 text-[3vmin] font-black text-[#34833a]" initial={{ scale: 0 }} animate={{ scale: 1 }}>✓</motion.span>}
          </motion.div>
          <motion.div className="mt-[2.4vmin] flex items-center gap-[2vmin] rounded-[2.8vmin] bg-[#fff4dd] px-[3vmin] py-[2.7vmin] text-[2.15vmin] leading-snug text-[#806747]" initial={{ opacity: 0, y: 12 }} animate={{ opacity: beat >= 3 ? 1 : 0, y: beat >= 3 ? 0 : 12 }}>
            <span className="flex h-[6vmin] w-[6vmin] shrink-0 items-center justify-center rounded-full bg-[#f1d9a9] text-[2.7vmin] font-black text-[#805b2f]">?</span>
            <span><b className="text-[#76542e]">Review &amp; select</b><br />Choose the venue that feels right. The place cue is editable text, not a venue confirmation.</span>
          </motion.div>
          <div className="mt-auto">
            <motion.div className="rounded-full bg-[#3dcc44] py-[2.8vmin] text-center text-[2.8vmin] font-extrabold text-[#173b2d]" animate={beat >= 4 ? { y: [7, 0], opacity: [0, 1] } : { y: 7, opacity: 0 }}>
              Save draft
            </motion.div>
            <motion.div className="mt-[2vmin] text-center text-[2.2vmin] font-bold text-[#718172]" animate={{ opacity: beat >= 4 ? 1 : 0 }}>
              You review. You decide. · Your words. Your plan.
            </motion.div>
          </div>
          <motion.div className="pointer-events-none absolute inset-[1.5%] rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/50" animate={{ opacity: beat >= 5 ? .9 : 0, scale: beat >= 5 ? 1.025 : .98 }} transition={{ duration: .55 }} />
        </div>
      </PhoneShell>
    </SceneWrap>
  );
}
