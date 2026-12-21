import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { PhoneShell, SceneWrap } from '../FilmPrimitives';

export function QuickDraftOpen() {
  const [beat, setBeat] = useState(0);
  useSceneTimer([
    { time: 500, callback: () => setBeat(1) },
    { time: 1450, callback: () => setBeat(2) },
    { time: 2700, callback: () => setBeat(3) },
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
        <span className="text-[1.9vmin] font-extrabold uppercase tracking-[.13em] text-[#647668]">Quick Draft · 01 / 03</span>
      </div>
      <PhoneShell className="absolute left-[6%] top-[12%] h-[83%] w-[88%]">
        <div className="flex h-full flex-col px-[7%] pb-[7%] pt-[12%]">
          <div className="flex items-center gap-[2.5vmin] border-b border-[#e9e5d9] pb-[3.5vmin]">
            <div className="flex h-[9vmin] w-[9vmin] items-center justify-center rounded-full bg-[#e5f3df] text-[3.5vmin] font-black text-[#287536]">M</div>
            <div>
              <div className="text-[3.5vmin] font-bold tracking-[-.03em]">Make a plan</div>
              <div className="mt-[.7vmin] text-[2.25vmin] text-[#758476]">A little idea is enough to begin.</div>
            </div>
          </div>
          <div className="mt-[5vmin] text-[2.1vmin] font-bold uppercase tracking-[.12em] text-[#7d8a7c]">Your idea</div>
          <motion.div
            className="relative mt-[1.7vmin] rounded-[3.5vmin] border bg-white px-[4vmin] py-[3.8vmin] text-[3.35vmin] font-medium leading-[1.38]"
            animate={{ scale: beat >= 1 ? 1.012 : 1, borderColor: beat >= 1 ? '#9ccf95' : '#dedacc' }}
            transition={{ duration: .3 }}
          >
            Let’s have coffee at Sunroom Cafe tomorrow at 9 pm
            <motion.i className="ml-1 inline-block h-[2.9vmin] w-[.55vmin] translate-y-[.4vmin] bg-[#3dcc44]" animate={{ opacity: [1, 0, 1] }} transition={{ duration: .8, repeat: Infinity }} />
          </motion.div>
          <motion.div
            className="mt-[3vmin] rounded-[2.8vmin] bg-[#f1f4eb] px-[3.5vmin] py-[2.6vmin] text-[2.45vmin] leading-snug text-[#687668]"
            animate={{ opacity: beat >= 2 ? 1 : .45 }}
          >
            <b className="text-[#315b39]">{beat >= 2 ? 'Ready to shape it.' : 'Words stay yours.'}</b>
            <span className="block mt-[.8vmin]">No blank-page stare. Just say what you mean.</span>
          </motion.div>
          <div className="mt-auto">
            <motion.div
              className="rounded-full bg-[#3dcc44] py-[2.8vmin] text-center text-[2.8vmin] font-extrabold text-[#173b2d]"
              animate={beat >= 3 ? { scale: [1, 1.045, 1], y: [0, -2, 0] } : { scale: 1 }}
              transition={{ duration: .42 }}
            >
              Create draft
            </motion.div>
            <motion.div className="mt-[2vmin] text-center text-[2.15vmin] font-semibold text-[#718172]" animate={{ opacity: beat >= 4 ? 1 : 0 }}>
              A quick draft, made locally.
            </motion.div>
          </div>
          <motion.div className="pointer-events-none absolute inset-[1.5%] rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/50" animate={{ opacity: beat >= 5 ? .9 : 0, scale: beat >= 5 ? 1.025 : .98 }} transition={{ duration: .55 }} />
        </div>
      </PhoneShell>
    </SceneWrap>
  );
}
