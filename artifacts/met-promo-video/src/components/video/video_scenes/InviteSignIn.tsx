import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { MetMark, PhoneShell, SceneWrap } from '../FilmPrimitives';

export function InviteSignIn() {
  const [beat, setBeat] = useState(0);
  useSceneTimer([
    { time: 500, callback: () => setBeat(1) },
    { time: 1450, callback: () => setBeat(2) },
    { time: 2550, callback: () => setBeat(3) },
    { time: 3650, callback: () => setBeat(4) },
    { time: 5050, callback: () => setBeat(5) },
  ]);
  return (
    <SceneWrap dark exit="up">
      <div className="absolute inset-x-[7%] top-[3.5%] z-10 flex items-center justify-between text-[#f4f0e4]">
        <div className="flex items-center gap-[1.8vmin]">
          <img src={`${import.meta.env.BASE_URL}images/met-app-icon.png`} alt="" className="h-[6vmin] w-[6vmin] rounded-[1.8vmin]" />
          <span className="text-[2.8vmin] font-extrabold tracking-[-.06em]">met</span>
        </div>
        <span className="text-[1.9vmin] font-extrabold uppercase tracking-[.13em] text-white/65">Plan invitation · 02 / 03</span>
      </div>
      <PhoneShell className="absolute left-[6%] top-[12%] h-[83%] w-[88%]">
        <div className="flex h-full flex-col items-center px-[8%] pb-[7%] pt-[14%] text-center">
          <motion.div animate={beat >= 1 ? { rotate: [0, -7, 0], scale: [1, 1.06, 1] } : { scale: 1 }} transition={{ duration: .5 }}><MetMark size={72} /></motion.div>
          <div className="mt-[2.6vmin] text-[3.8vmin] font-extrabold tracking-[-.04em]">Welcome to Met</div>
          <div className="mt-[1vmin] max-w-[90%] text-[2.35vmin] leading-snug text-[#768477]">Sign in to continue to Maya’s plan. Your invitation stays with you.</div>
          <motion.div className="mt-[4vmin] w-full rounded-[3vmin] border border-[#dedacc] bg-white px-[3.5vmin] py-[3vmin] text-left" animate={beat >= 2 ? { borderColor: '#8fcf88', scale: 1.012 } : { scale: 1 }} transition={{ duration: .3 }}>
            <div className="text-[2vmin] font-bold uppercase tracking-[.12em] text-[#7b897b]">Demo account</div>
            <div className="mt-[.9vmin] text-[3.1vmin] font-semibold">Eli Rivera</div>
          </motion.div>
          <motion.div className="mt-[2.2vmin] w-full rounded-full bg-[#3dcc44] py-[2.9vmin] text-[2.75vmin] font-extrabold text-[#173b2d]" animate={beat >= 2 ? { scale: [1, 1.035, 1] } : { scale: 1 }} transition={{ duration: .38 }}>
            Continue
          </motion.div>
          <motion.div className="mt-[2.6vmin] flex w-full items-center justify-center gap-[1.6vmin] rounded-[2.7vmin] border border-[#cde8c8] bg-[#eef8e9] px-[2vmin] py-[2.4vmin] text-[2.2vmin] font-bold text-[#34763a]" initial={{ opacity: 0, y: 12 }} animate={{ opacity: beat >= 3 ? 1 : 0, y: beat >= 3 ? 0 : 12 }}>
            <motion.span className="flex h-[5.4vmin] w-[5.4vmin] items-center justify-center rounded-full bg-[#3dcc44] text-[2.8vmin] text-[#173b2d]" animate={beat >= 4 ? { scale: [0, 1.15, 1] } : { scale: .75 }}>✓</motion.span>
            Valid invite accepted
          </motion.div>
          <motion.div className="mt-[2.3vmin] text-[2.2vmin] font-semibold text-[#758476]" animate={{ opacity: beat >= 4 ? 1 : .4 }}>Returned to the plan automatically</motion.div>
          <motion.div className="mt-auto pt-[3vmin] text-[2vmin] font-extrabold uppercase tracking-[.13em] text-[#58745b]">
            Invite <span className="text-[#3dcc44]">→</span> Sign in <span className="text-[#3dcc44]">→</span> Accepted
          </motion.div>
          <motion.div className="pointer-events-none absolute inset-[1.5%] rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/50" animate={{ opacity: beat >= 5 ? .9 : 0, scale: beat >= 5 ? 1.025 : .98 }} transition={{ duration: .55 }} />
        </div>
      </PhoneShell>
    </SceneWrap>
  );
}
