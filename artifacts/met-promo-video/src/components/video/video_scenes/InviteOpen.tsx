import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { PhoneShell, SceneWrap } from '../FilmPrimitives';

export function InviteOpen() {
  const [beat, setBeat] = useState(0);
  useSceneTimer([
    { time: 500, callback: () => setBeat(1) },
    { time: 1550, callback: () => setBeat(2) },
    { time: 2850, callback: () => setBeat(3) },
    { time: 4050, callback: () => setBeat(4) },
    { time: 5050, callback: () => setBeat(5) },
  ]);
  return (
    <SceneWrap exit="scale">
      <div className="absolute inset-x-[7%] top-[3.5%] z-10 flex items-center justify-between text-[#173b2d]">
        <div className="flex items-center gap-[1.8vmin]">
          <img src={`${import.meta.env.BASE_URL}images/met-app-icon.png`} alt="" className="h-[6vmin] w-[6vmin] rounded-[1.8vmin]" />
          <span className="text-[2.8vmin] font-extrabold tracking-[-.06em]">met</span>
        </div>
        <span className="text-[1.9vmin] font-extrabold uppercase tracking-[.13em] text-[#647668]">Plan invitation · 01 / 03</span>
      </div>
      <PhoneShell className="absolute left-[6%] top-[12%] h-[83%] w-[88%]">
        <div className="flex h-full flex-col px-[7%] pb-[7%] pt-[12%]">
          <div className="flex items-center justify-between border-b border-[#e8e3d8] pb-[2.8vmin]">
            <div>
              <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#7b897b]">Invitation</div>
              <div className="mt-[.6vmin] text-[3.5vmin] font-extrabold">A friend made a plan</div>
            </div>
            <div className="rounded-full bg-[#e7f4e1] px-[2.2vmin] py-[1.2vmin] text-[1.75vmin] font-extrabold uppercase tracking-[.1em] text-[#297536]">Friend plan</div>
          </div>
          <motion.div className="relative mt-[2.6vmin] overflow-hidden rounded-[4vmin] bg-[#173b2d]" initial={{ opacity: 0, scale: .97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .5, delay: .1 }}>
            <img src={`${import.meta.env.BASE_URL}images/sunroom-cafe-cover.jpg`} alt="" className="h-[29vmin] w-full object-cover opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102f24]/95 via-transparent to-transparent" />
            <div className="absolute bottom-[2.8vmin] left-[3.5vmin] right-[3.5vmin] text-[#f4f0e4]">
              <div className="text-[1.9vmin] font-bold uppercase tracking-[.14em] text-[#b5ddb0]">Maya invited you</div>
              <div className="mt-[.7vmin] text-[3.9vmin] font-extrabold leading-tight tracking-[-.04em]">Coffee at Sunroom Cafe</div>
            </div>
          </motion.div>
          <div className="mt-[2.5vmin] flex items-center gap-[2.4vmin]">
            <div className="flex h-[8vmin] w-[8vmin] items-center justify-center rounded-full bg-[#f2d9c7] text-[3.5vmin] font-black text-[#805b43]">M</div>
            <div className="flex-1"><div className="text-[2.8vmin] font-extrabold">Maya</div><div className="mt-[.4vmin] text-[2.2vmin] text-[#758476]">Tomorrow · 9:00 PM</div></div>
            <motion.div className="rounded-full bg-[#3dcc44] px-[3.4vmin] py-[1.9vmin] text-[2.2vmin] font-extrabold text-[#173b2d]" animate={beat >= 3 ? { scale: [1, 1.07, 1] } : { scale: 1 }} transition={{ duration: .4 }}>Open</motion.div>
          </div>
          <motion.div className="mt-[2.4vmin] rounded-[2.8vmin] border border-[#e8e4d8] bg-white/70 px-[3.4vmin] py-[2.6vmin] text-[2.35vmin] font-semibold leading-snug text-[#667668]" initial={{ opacity: 0, y: 10 }} animate={{ opacity: beat >= 2 ? 1 : 0, y: beat >= 2 ? 0 : 10 }}>
            “I saved you a spot by the window.”
          </motion.div>
          <motion.div className="mt-auto flex items-center gap-[1.5vmin] pt-[2vmin] text-[2vmin] font-extrabold uppercase tracking-[.12em] text-[#738174]" animate={{ opacity: beat >= 4 ? 1 : .3 }}>
            <span className="h-[1.7vmin] w-[1.7vmin] rounded-full bg-[#3dcc44]" />Invite received
          </motion.div>
          <motion.div className="pointer-events-none absolute inset-[1.5%] rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/50" animate={{ opacity: beat >= 5 ? .9 : 0, scale: beat >= 5 ? 1.025 : .98 }} transition={{ duration: .55 }} />
        </div>
      </PhoneShell>
    </SceneWrap>
  );
}
