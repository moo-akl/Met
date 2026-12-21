import { useState } from 'react';
import { motion } from 'framer-motion';
import { useSceneTimer } from '@/lib/video';
import { VenueSandboxFrame, type SandboxCaptionBeat } from './VenueSandboxFrame';

const CAPTION_BEATS: SandboxCaptionBeat[] = [
  { time: 0, text: 'INVITATION ONLY', tag: 'SAMPLE OWNER FLOW' },
  { time: 3000, text: 'CHOOSE VISITORS', tag: 'SAMPLE · NOT SENT' },
];

const VISITORS = ['Maya Chen', 'Diego Ramirez', 'Eli Bennett', 'Marisol Vega'];

export function VenueOwnerInvitation() {
  const [pickerOpen, setPickerOpen] = useState(false);
  useSceneTimer([{ time: 3000, callback: () => setPickerOpen(true) }]);

  return (
    <VenueSandboxFrame
      chapter="Past visitor invites · 09 / 12"
      captionBeats={CAPTION_BEATS}
    >
      {pickerOpen ? <PastVisitorPicker /> : <InvitationOnlyForm />}
    </VenueSandboxFrame>
  );
}

function ScreenTopBar({ title }: { title: string }) {
  return (
    <div className="flex shrink-0 items-center border-b border-[#e5e5e2] px-[5%] py-[3.5%]">
      <span className="mr-[4%] text-[4vmin] leading-none text-[#34433b]">‹</span>
      <span className="text-[2.65vmin] font-bold">{title}</span>
      <span className="ml-auto rounded-full bg-[#e8f5e5] px-[2.2vmin] py-[.9vmin] text-[1.45vmin] font-extrabold uppercase tracking-[.08em] text-[#287536]">
        SAMPLE DRAFT
      </span>
    </div>
  );
}

function SandboxLabel() {
  return (
    <div className="mx-[5%] mt-[3%] flex items-center gap-[1.5vmin] rounded-[2.2vmin] bg-[#edf7e8] px-[3%] py-[2%] text-[1.55vmin] font-bold uppercase tracking-[.08em] text-[#287536]">
      <span className="h-[1.3vmin] w-[1.3vmin] rounded-full bg-[#3dcc44]" />
      Sandbox preview · sample data
    </div>
  );
}

function InvitationOnlyForm() {
  return (
    <div className="flex h-full flex-col">
      <ScreenTopBar title="New event" />
      <SandboxLabel />
      <div className="flex min-h-0 flex-1 flex-col gap-[3%] overflow-hidden px-[5%] pt-[3%]">
        <FieldRow label="Title" value="Courtyard Sessions" />
        <FieldRow label="Starts" value="Tomorrow · 7:00 PM" />
        <section className="rounded-[2.6vmin] border border-[#e5e5e2] bg-white px-[4%] py-[3.5%]">
          <div className="text-[2.4vmin] font-bold">Guest settings</div>
          <div className="mt-[2.5%] text-[1.7vmin] font-semibold text-[#647168]">Visibility</div>
          <div className="mt-[1.5%] grid grid-cols-2 rounded-[2vmin] bg-[#f0f1ed] p-[1%]">
            <div className="flex min-h-[6.7vmin] items-center justify-center rounded-[1.7vmin] text-[1.85vmin] font-semibold text-[#657066]">
              Public
            </div>
            <div className="flex min-h-[6.7vmin] items-center justify-center rounded-[1.7vmin] border border-[#3dcc44] bg-white text-[1.85vmin] font-bold text-[#287536]">
              Invitation only
            </div>
          </div>
          <div className="mt-[3%] flex items-center justify-between gap-[2%]">
            <div className="min-w-0">
              <div className="text-[2vmin] font-bold">Invite previous visitors</div>
              <div className="mt-[.7%] text-[1.48vmin] leading-snug text-[#66736b]">
                Only people who have checked in can be invited.
              </div>
            </div>
            <div className="flex shrink-0 items-center rounded-[2vmin] border border-[#cfd9cf] bg-[#fafaf8] px-[2.5%] py-[2.4%] text-[1.6vmin] font-bold text-[#287536]">
              <span className="mr-[1vmin] text-[2.1vmin]">＋</span>
              Choose visitors
            </div>
          </div>
        </section>
        <div className="rounded-[2.3vmin] border border-dashed border-[#d6ded3] px-[4%] py-[2.7%] text-[1.55vmin] text-[#758177]">
          No event has been created or shared.
        </div>
      </div>
      <div className="shrink-0 border-t border-[#e4e5df] bg-[#fafaf8] px-[5%] py-[3%]">
        <div className="flex min-h-[7.5vmin] items-center justify-center rounded-[2.2vmin] bg-[#3dcc44] text-[1.95vmin] font-bold text-[#173b2d]">
          Create event
        </div>
      </div>
    </div>
  );
}

function FieldRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[2.3vmin] border border-[#e5e5e2] bg-white px-[4%] py-[2.4%]">
      <div className="text-[1.55vmin] font-semibold text-[#77827a]">{label}</div>
      <div className="mt-[.8%] text-[2.05vmin] font-semibold">{value}</div>
    </div>
  );
}

function PastVisitorPicker() {
  return (
    <div className="flex h-full flex-col bg-[#fafaf8]">
      <header className="flex shrink-0 items-center justify-between border-b border-[#e4e5df] px-[5%] py-[4%]">
        <div>
          <div className="text-[2.55vmin] font-bold">Invite previous visitors</div>
          <div className="mt-[.5%] text-[1.65vmin] text-[#758177]">1 selected</div>
        </div>
        <span className="text-[3.5vmin] leading-none text-[#69756c]">×</span>
      </header>
      <div className="mx-[4.5%] mt-[3%] flex min-h-[7vmin] items-center gap-[2%] rounded-[2vmin] border border-[#e1e3dc] bg-white px-[3%] text-[1.8vmin] text-[#7b867d]">
        <span className="text-[2.7vmin]">⌕</span>
        Search visitors
      </div>
      <div className="mx-[5%] mt-[2%] flex items-center gap-[1.4vmin] text-[1.65vmin] font-bold text-[#2f9637]">
        <span className="flex h-[2.7vmin] w-[2.7vmin] items-center justify-center rounded-full border border-[#3dcc44] text-[1.7vmin]">✓</span>
        1 selected · sample
      </div>
      <div className="min-h-0 flex-1 px-[5%]">
        {VISITORS.map((name, index) => (
          <div key={name} className="flex min-h-[8.2vmin] items-center gap-[3%] border-b border-[#e4e5df]">
            <div className="flex h-[5.7vmin] w-[5.7vmin] shrink-0 items-center justify-center rounded-full bg-[#e6efe2] text-[2vmin] font-bold text-[#287536]">
              {name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[1.9vmin] font-semibold">{name}</div>
              <div className="mt-[.4%] text-[1.4vmin] text-[#7a847c]">
                {index === 0 ? '8 sample visits' : `${5 - index} sample visits`}
              </div>
            </div>
            <span className={`flex h-[3.2vmin] w-[3.2vmin] items-center justify-center rounded-full border text-[1.9vmin] ${index === 0 ? 'border-[#3dcc44] text-[#2f9637]' : 'border-[#9aa39b] text-transparent'}`}>
              ✓
            </span>
          </div>
        ))}
      </div>
      <footer className="shrink-0 border-t border-[#e4e5df] bg-[#fafaf8] px-[5%] py-[3%]">
        <motion.div
          className="flex min-h-[7vmin] items-center justify-center rounded-[2.2vmin] bg-[#3dcc44] text-[1.85vmin] font-bold text-[#173b2d]"
          animate={{ scale: [1, 1.015, 1] }}
          transition={{ duration: 1.1, repeat: Infinity, repeatDelay: 2.4 }}
        >
          Done · 1
        </motion.div>
      </footer>
    </div>
  );
}
