import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { PhoneShell, SceneWrap } from '../FilmPrimitives';

export function QuickDraftParse() {
  const [beat, setBeat] = useState(0);
  useSceneTimer([
    { time: 500, callback: () => setBeat(1) },
    { time: 1350, callback: () => setBeat(2) },
    { time: 2200, callback: () => setBeat(3) },
    { time: 3150, callback: () => setBeat(4) },
    { time: 5050, callback: () => setBeat(5) },
  ]);
  return (
    <SceneWrap dark exit="up">
      <div className="absolute inset-x-[7%] top-[3.5%] z-10 flex items-center justify-between text-[#f4f0e4]">
        <div className="flex items-center gap-[1.8vmin]">
          <img src={`${import.meta.env.BASE_URL}images/met-app-icon.png`} alt="" className="h-[6vmin] w-[6vmin] rounded-[1.8vmin]" />
          <span className="text-[2.8vmin] font-extrabold tracking-[-.06em]">met</span>
        </div>
        <span className="text-[1.9vmin] font-extrabold uppercase tracking-[.13em] text-white/65">Quick Draft · 02 / 03</span>
      </div>
      <PhoneShell className="absolute left-[6%] top-[12%] h-[83%] w-[88%]">
        <div className="flex h-full flex-col px-[7%] pb-[7%] pt-[12%]">
          <div className="flex items-center justify-between border-b border-[#e6e1d5] pb-[3.5vmin]">
            <div>
              <div className="text-[2.15vmin] font-bold uppercase tracking-[.12em] text-[#788578]">Quick Draft</div>
              <div className="mt-[.7vmin] text-[3.6vmin] font-extrabold tracking-[-.035em]">New plan</div>
            </div>
            <div className="rounded-full bg-[#e4f4de] px-[2.7vmin] py-[1.4vmin] text-[1.9vmin] font-extrabold uppercase tracking-[.1em] text-[#297536]">Draft</div>
          </div>
          <div className="mt-[3.5vmin] text-[2.25vmin] leading-snug text-[#687668]">A small draft from your own words.</div>
          <div className="mt-[3vmin] flex flex-col gap-[2.1vmin]">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: beat >= 1 ? 1 : 0, y: beat >= 1 ? 0 : 12 }} transition={{ duration: .38 }}>
              <div className="rounded-[3vmin] border border-[#e4e0d4] bg-white/80 px-[3.5vmin] py-[2.8vmin]">
                <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#7b897b]">Title</div>
                <div className="mt-[.7vmin] text-[3.4vmin] font-bold">Coffee</div>
              </div>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: beat >= 2 ? 1 : 0, y: beat >= 2 ? 0 : 12 }} transition={{ duration: .38 }}>
              <div className="rounded-[3vmin] border border-[#bde8b8] bg-[#edf7e8] px-[3.5vmin] py-[2.8vmin]">
                <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#718473]">When</div>
                <div className="mt-[.7vmin] text-[3.4vmin] font-bold">Tomorrow · 9:00 PM</div>
              </div>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 12, scale: .97 }} animate={{ opacity: beat >= 3 ? 1 : 0, y: beat >= 3 ? 0 : 12, scale: beat >= 3 ? 1 : .97 }} transition={{ duration: .42 }}>
              <div className="rounded-[3vmin] border border-[#e4e0d4] bg-white/80 px-[3.5vmin] py-[2.8vmin]">
                <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#7b897b]">Place cue</div>
                <div className="mt-[.7vmin] text-[3.4vmin] font-bold">Sunroom Cafe</div>
              </div>
            </motion.div>
          </div>
          <motion.div
            className="mt-[3vmin] flex items-start gap-[2vmin] rounded-[2.8vmin] border-l-[.8vmin] border-[#3dcc44] bg-[#f0f5e9] px-[3vmin] py-[2.6vmin] text-[2.2vmin] leading-[1.4] text-[#637365]"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: beat >= 4 ? 1 : 0, y: beat >= 4 ? 0 : 14 }}
            transition={{ duration: .38 }}
          >
            <span className="text-[2.8vmin] font-black text-[#2e8539]">i</span>
            <span><b className="text-[#315b39]">From your words.</b> Editable text—not a confirmed venue match.</span>
          </motion.div>
          <motion.div className="mt-auto pt-[2vmin] text-center text-[2vmin] font-extrabold uppercase tracking-[.14em] text-[#527354]" animate={{ opacity: beat >= 4 ? 1 : .35 }}>
            Title · time · place cue
          </motion.div>
          <motion.div className="pointer-events-none absolute inset-[1.5%] rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/50" animate={{ opacity: beat >= 5 ? .9 : 0, scale: beat >= 5 ? 1.025 : .98 }} transition={{ duration: .55 }} />
        </div>
      </PhoneShell>
    </SceneWrap>
  );
}
