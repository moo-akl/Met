import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { PhoneShell, SceneWrap } from '../FilmPrimitives';

export function InviteDetails() {
  const [beat, setBeat] = useState(0);
  useSceneTimer([
    { time: 500, callback: () => setBeat(1) },
    { time: 1400, callback: () => setBeat(2) },
    { time: 2450, callback: () => setBeat(3) },
    { time: 3550, callback: () => setBeat(4) },
    { time: 5050, callback: () => setBeat(5) },
  ]);
  return (
    <SceneWrap exit="scale">
      <div className="absolute inset-x-[7%] top-[3.5%] z-10 flex items-center justify-between text-[#173b2d]">
        <div className="flex items-center gap-[1.8vmin]">
          <img src={`${import.meta.env.BASE_URL}images/met-app-icon.png`} alt="" className="h-[6vmin] w-[6vmin] rounded-[1.8vmin]" />
          <span className="text-[2.8vmin] font-extrabold tracking-[-.06em]">met</span>
        </div>
        <span className="text-[1.9vmin] font-extrabold uppercase tracking-[.13em] text-[#647668]">Plan invitation · 03 / 03</span>
      </div>
      <PhoneShell className="absolute left-[6%] top-[12%] h-[83%] w-[88%]">
        <div className="flex h-full flex-col px-[7%] pb-[7%] pt-[12%]">
          <div className="flex items-center justify-between border-b border-[#e8e3d8] pb-[2.8vmin]">
            <div className="text-[3.2vmin] font-extrabold">Plan details</div>
            <motion.div className="rounded-full bg-[#e3f4dd] px-[2.5vmin] py-[1.3vmin] text-[1.85vmin] font-extrabold uppercase tracking-[.1em] text-[#287536]" initial={{ opacity: 0, scale: .75 }} animate={{ opacity: beat >= 1 ? 1 : 0, scale: beat >= 1 ? 1 : .75 }}>You’re going</motion.div>
          </div>
          <motion.div className="relative mt-[2.5vmin] overflow-hidden rounded-[3.8vmin] bg-[#173b2d]" initial={{ opacity: 0, scale: .97 }} animate={{ opacity: beat >= 1 ? 1 : 0, scale: beat >= 1 ? 1 : .97 }} transition={{ duration: .45 }}>
            <img src={`${import.meta.env.BASE_URL}images/sunroom-cafe-cover.jpg`} alt="" className="h-[24vmin] w-full object-cover opacity-90" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#102f24]/90 to-transparent" />
            <div className="absolute bottom-[2.4vmin] left-[3vmin] text-[#f4f0e4]">
              <div className="text-[1.9vmin] font-bold uppercase tracking-[.13em] text-[#bedbbb]">Tomorrow · 9:00 PM</div>
              <div className="mt-[.55vmin] text-[3.6vmin] font-extrabold leading-tight tracking-[-.035em]">Coffee at Sunroom Cafe</div>
            </div>
          </motion.div>
          <motion.div className="mt-[2vmin] flex items-center gap-[2vmin] text-[2.3vmin] font-semibold text-[#617264]" animate={{ opacity: beat >= 2 ? 1 : 0, x: beat >= 2 ? 0 : 14 }}>
            <span className="flex h-[6.5vmin] w-[6.5vmin] items-center justify-center rounded-full bg-[#f2d9c7] text-[2.8vmin] font-black text-[#805b43]">M</span>
            <span>Hosted by Maya</span>
            <span className="ml-auto rounded-full bg-[#edf5e9] px-[2.3vmin] py-[1.2vmin] text-[1.85vmin] font-bold text-[#36733d]">2 going</span>
          </motion.div>
          <motion.div className="mt-[2.3vmin] rounded-[3vmin] border border-[#dedacc] bg-white px-[3.3vmin] py-[2.7vmin]" initial={{ opacity: 0, y: 18 }} animate={{ opacity: beat >= 3 ? 1 : 0, y: beat >= 3 ? 0 : 18 }} transition={{ duration: .4 }}>
            <div className="text-[1.95vmin] font-extrabold uppercase tracking-[.14em] text-[#7c897b]">A note from Maya</div>
            <div className="mt-[1.1vmin] font-[var(--font-display)] text-[3vmin] font-semibold leading-tight">“So glad you’re coming, Eli. I saved you a spot by the window.”</div>
          </motion.div>
          <motion.div className="mt-auto flex items-center gap-[1.5vmin] pt-[2vmin] text-[2vmin] font-bold text-[#3b7b40]" animate={{ opacity: beat >= 4 ? 1 : .3 }}>
            <span className="flex h-[4.8vmin] w-[4.8vmin] items-center justify-center rounded-full bg-[#3dcc44] text-[2.4vmin] text-[#173b2d]">✓</span>Welcome note included
          </motion.div>
          <motion.div className="pointer-events-none absolute inset-[1.5%] rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/50" animate={{ opacity: beat >= 5 ? .9 : 0, scale: beat >= 5 ? 1.025 : .98 }} transition={{ duration: .55 }} />
        </div>
      </PhoneShell>
    </SceneWrap>
  );
}
