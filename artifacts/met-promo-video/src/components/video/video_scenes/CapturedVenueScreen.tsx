import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { useSceneTimer } from '@/lib/video';
import { PhoneShell, SceneWrap } from '../FilmPrimitives';

export type VenueCaptionBeat = {
  time: number;
  text: string;
  tag: string;
};

export type VenueCaptureBeat = {
  time: number;
  capture: string;
  alt: string;
};

type CapturedVenueScreenProps = {
  capture: string;
  alt: string;
  captureBeats?: VenueCaptureBeat[];
  chapter: string;
  captionBeats: VenueCaptionBeat[];
  dark?: boolean;
};

export function CapturedVenueScreen({
  capture,
  alt,
  captureBeats = [],
  chapter,
  captionBeats,
  dark = false,
}: CapturedVenueScreenProps) {
  const [activeCapture, setActiveCapture] = useState(0);
  const [outro, setOutro] = useState(false);
  const [activeCaption, setActiveCaption] = useState(0);
  const [progress, setProgress] = useState(0);
  const currentCaption = captionBeats[activeCaption] ?? captionBeats[0];
  const currentCapture = captureBeats[activeCapture];
  const imageSrc = `${import.meta.env.BASE_URL}images/app-captures/${currentCapture?.capture ?? capture}.png`;
  const imageAlt = currentCapture?.alt ?? alt;
  const captionEvents = captionBeats.slice(1).map((beat, index) => ({
    time: beat.time,
    callback: () => setActiveCaption(index + 1),
  }));
  const captureEvents = captureBeats.slice(1).map((beat, index) => ({
    time: beat.time,
    callback: () => setActiveCapture(index + 1),
  }));
  const progressEvents = [1000, 2000, 3000, 4000, 5000].map((time, index) => ({
    time,
    callback: () => setProgress(index + 1),
  }));

  useSceneTimer([
    { time: 5050, callback: () => setOutro(true) },
    ...captionEvents,
    ...captureEvents,
    ...progressEvents,
  ]);

  return (
    <SceneWrap dark={dark} exit="scale">
      <div
        className={`absolute inset-x-[7%] top-[3.5%] z-20 flex items-center justify-between ${
          dark ? 'text-[#f4f0e4]' : 'text-[#173b2d]'
        }`}
      >
        <div className="flex items-center gap-[1.5vmin]">
          <img
            src={`${import.meta.env.BASE_URL}images/met-app-icon.png`}
            alt=""
            className="h-[6vmin] w-[6vmin] rounded-[1.8vmin]"
          />
          <span className="text-[2.8vmin] font-extrabold tracking-[-.06em]">met</span>
        </div>
        <span
          className={`max-w-[68%] text-right text-[1.9vmin] font-extrabold uppercase tracking-[.13em] ${
            dark ? 'text-white/70' : 'text-[#647668]'
          }`}
        >
          {chapter}
        </span>
      </div>

      <div
        className={`absolute left-[6%] top-[10.75%] z-20 h-[.28vmin] w-[88%] overflow-hidden rounded-full ${
          dark ? 'bg-white/20' : 'bg-[#173b2d]/10'
        }`}
      >
        <motion.div
          className="h-full w-full origin-left rounded-full bg-[#3dcc44]"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: progress / 5 }}
          transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </div>

      <PhoneShell className="absolute left-[6%] top-[12%] z-10 h-[83%] w-[88%]" dark={dark}>
        <div className="absolute inset-x-[1%] bottom-[3.5%] top-[6.5%] flex items-center justify-center overflow-hidden rounded-[6.5vmin] bg-[#f5f3ec]">
          <img
            key={imageSrc}
            src={imageSrc}
            alt={imageAlt}
            className="max-h-full max-w-full object-contain"
            draggable={false}
          />
        </div>
        <motion.div
          className="pointer-events-none absolute inset-[1.5%] z-20 rounded-[7vmin] border-[.45vmin] border-[#3dcc44]/70"
          animate={{ opacity: outro ? 0.95 : 0, scale: outro ? 1.025 : 0.98 }}
          transition={{ duration: 0.68, ease: [0.2, 0.8, 0.2, 1] }}
        />
      </PhoneShell>

      {currentCaption && (
        <div className="absolute inset-x-[6%] bottom-[0.55%] z-30 flex justify-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={`${currentCaption.text}-${currentCaption.tag}`}
              className="flex max-w-full items-center gap-[1.6vmin] rounded-full border-[.35vmin] border-[#3dcc44] bg-[#173b2d] px-[2.2vmin] py-[0.35vmin] shadow-[0_1.3vmin_2.6vmin_rgba(16,47,36,.34)]"
              initial={{ opacity: 0, y: 4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 0, scale: 0.99 }}
              transition={{ duration: 0.38, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <span className="whitespace-nowrap text-[4.6vmin] font-black uppercase leading-none tracking-[-.035em] text-[#f4f0e4]">
                {currentCaption.text}
              </span>
              <span className="shrink-0 rounded-full bg-[#3dcc44] px-[1.5vmin] py-[0.6vmin] text-[2.2vmin] font-black uppercase leading-none tracking-[.03em] text-[#173b2d]">
                {currentCaption.tag}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </SceneWrap>
  );
}
