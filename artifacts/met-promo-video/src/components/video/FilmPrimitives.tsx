import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

const EASE = [0.2, 0.8, 0.2, 1] as const;

export function MetMark({ dark = false, size = 38 }: { dark?: boolean; size?: number }) {
  return (
    <div
      className="relative flex shrink-0 items-center justify-center overflow-hidden rounded-[14px]"
      style={{ width: size, height: size, background: dark ? '#173b2d' : '#3dcc44' }}
    >
      <img
        src={`${import.meta.env.BASE_URL}images/met-app-icon.png`}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
    </div>
  );
}

export function BrandLine({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 ${dark ? 'text-[#f4f0e4]' : 'text-[#173b2d]'}`}>
      <MetMark dark={dark} size={34} />
      <span className="text-[3.1vmin] font-extrabold tracking-[-0.06em]">met</span>
      <span className={`ml-1 text-[1.5vmin] font-bold uppercase tracking-[0.17em] ${dark ? 'text-white/55' : 'text-[#617567]'}`}>
        made for real life
      </span>
    </div>
  );
}

export function SceneWrap({
  children,
  dark = false,
  exit = 'left',
  gentle = false,
}: {
  children: ReactNode;
  dark?: boolean;
  exit?: 'left' | 'up' | 'scale';
  gentle?: boolean;
}) {
  const exitMotion = gentle
    ? { opacity: 0, y: -12, scale: 0.995, rotate: 0 }
    : exit === 'up'
    ? { opacity: 0, y: -30, scale: 0.98 }
    : exit === 'scale'
      ? { opacity: 0, scale: 0.92, rotate: -1.5 }
      : { opacity: 0, x: -42, scale: 0.985 };
  return (
    <motion.section
      className={`absolute inset-0 overflow-hidden ${dark ? 'bg-[#173b2d] text-[#f4f0e4]' : 'bg-[#f4f0e4] text-[#173b2d]'}`}
      initial={{ opacity: 1, scale: gentle ? 1.008 : 1.025 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={exitMotion}
      transition={{ duration: gentle ? 0.72 : 0.48, ease: EASE }}
    >
      {children}
    </motion.section>
  );
}

export function Topline({
  index,
  label,
  dark = false,
}: {
  index: string;
  label: string;
  dark?: boolean;
}) {
  return (
    <div className="absolute left-[7%] right-[7%] top-[5.2%] z-20 flex items-center justify-between">
      <BrandLine dark={dark} />
      <div className={`flex items-center gap-2 text-[1.65vmin] font-bold uppercase tracking-[0.14em] ${dark ? 'text-white/60' : 'text-[#758476]'}`}>
        <span>{label}</span><span className={dark ? 'text-[#3dcc44]' : 'text-[#2e9e39]'}>{index}</span>
      </div>
    </div>
  );
}

export function PhoneShell({
  children,
  className = '',
  dark = false,
}: {
  children: ReactNode;
  className?: string;
  dark?: boolean;
}) {
  return (
    <motion.div
      className={`relative overflow-hidden rounded-[8vmin] border-[0.7vmin] border-[#173b2d] bg-[#fbf8ef] text-[#173b2d] ${className}`}
      style={{ boxShadow: '0 2.7vmin 7vmin rgba(17,47,35,.24), 0 0 0 1px rgba(17,47,35,.12)' }}
      initial={{ opacity: 1, y: 10, rotate: 0, scale: 1 }}
      animate={{ opacity: 1, y: 0, rotate: 0, scale: 1 }}
      exit={{ opacity: 0, y: -55, rotate: -3, scale: 0.96 }}
      transition={{ duration: 0.72, ease: EASE }}
    >
      <div className={`absolute left-1/2 top-[1.1%] z-30 h-[1.3%] w-[25%] -translate-x-1/2 rounded-full ${dark ? 'bg-[#102f24]' : 'bg-[#173b2d]'}`} />
      <div className="absolute left-[7%] top-[2.9%] z-30 text-[1.25vmin] font-bold text-[#647668]">9:41</div>
      <div className="absolute right-[7%] top-[3.2%] z-30 flex gap-[0.4vmin]">
        <i className="h-[0.7vmin] w-[0.7vmin] rounded-full bg-[#3dcc44]" />
        <i className="h-[0.7vmin] w-[0.7vmin] rounded-full bg-[#3dcc44]" />
        <i className="h-[0.7vmin] w-[0.7vmin] rounded-full bg-[#3dcc44]" />
      </div>
      <div className="relative h-full w-full">{children}</div>
      <div className="absolute bottom-[1%] left-1/2 z-30 h-[0.5%] w-[24%] -translate-x-1/2 rounded-full bg-[#173b2d]/70" />
    </motion.div>
  );
}

export function Field({
  label,
  value,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  icon: string;
  accent?: boolean;
}) {
  return (
    <div className={`flex items-start gap-[2.2vmin] rounded-[3.2vmin] border px-[3.5vmin] py-[2.4vmin] ${accent ? 'border-[#bde8b8] bg-[#edf7e8]' : 'border-[#e4e0d4] bg-white/75'}`}>
      <span className="flex h-[7vmin] w-[7vmin] shrink-0 items-center justify-center rounded-[2.3vmin] bg-[#e7f3df] text-[3.3vmin] font-bold text-[#297835]">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[1.7vmin] font-bold uppercase tracking-[0.12em] text-[#7b897b]">{label}</div>
        <div className="mt-[0.45vmin] text-[3.05vmin] font-bold leading-tight tracking-[-0.035em]">{value}</div>
      </div>
    </div>
  );
}

export function Kicker({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <div className={`inline-flex items-center gap-2 rounded-full px-[2.8vmin] py-[1.45vmin] text-[1.65vmin] font-extrabold uppercase tracking-[0.13em] ${dark ? 'bg-white/10 text-[#a9e8a2]' : 'bg-[#dff2d8] text-[#287536]'}`}>
      <span className="h-[1vmin] w-[1vmin] rounded-full bg-[#3dcc44]" />
      {children}
    </div>
  );
}
