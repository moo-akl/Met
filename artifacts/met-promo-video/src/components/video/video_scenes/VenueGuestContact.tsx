import { VenueSandboxFrame, type SandboxCaptionBeat } from './VenueSandboxFrame';

const CAPTION_BEATS: SandboxCaptionBeat[] = [
  { time: 0, text: 'OPTIONAL PERSONAL NOTE', tag: 'SAMPLE REQUEST' },
  { time: 3000, text: 'CONNECTION REQUEST', tag: 'NO CHAT BEFORE ACCEPTANCE' },
];

export function VenueGuestContact() {
  return (
    <VenueSandboxFrame
      chapter="Contact by request · 11 / 12"
      captionBeats={CAPTION_BEATS}
    >
      <ContactComposer />
    </VenueSandboxFrame>
  );
}

function ContactComposer() {
  return (
    <div className="flex h-full flex-col bg-[#fafaf8]">
      <header className="relative flex h-[8%] shrink-0 items-center justify-center border-b border-[#e4e5df]">
        <div className="h-[.55vmin] w-[9vmin] rounded-full bg-[#d5d7d1]" />
        <span className="absolute right-[5%] top-[25%] text-[2.5vmin] text-[#6d786f]">×</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-hidden px-[7%] pt-[4%] text-center">
        <div className="flex h-[11vmin] w-[11vmin] shrink-0 items-center justify-center rounded-full bg-[#e7efe3] text-[4.6vmin] font-bold text-[#287536]">M</div>
        <div className="mt-[1.4%] text-[2.35vmin] font-bold">Maya Chen</div>
        <div className="mt-[.5%] text-[1.42vmin] text-[#758177]">8 sample visits · Last seen today</div>
        <div className="mt-[2.5%] w-full rounded-[2.3vmin] border border-[#e4e5df] bg-white px-[4%] py-[3%] text-left">
          <div className="text-[1.42vmin] font-semibold text-[#637068]">Connection request</div>
          <div className="mt-[1%] text-[1.3vmin] leading-snug text-[#828b84]">Add a brief note if you like. This is a request, not a chat.</div>
        </div>
        <div className="mt-[3%] w-full rounded-[2.2vmin] border border-[#dce1d9] bg-[#f5f6f2] px-[4%] py-[3%] text-left">
          <div className="min-h-[13vmin] text-[1.7vmin] leading-snug text-[#9aa29b]">
            Add a personal note… (optional)
          </div>
          <div className="border-t border-[#e1e4de] pt-[1.7%] text-right text-[1.2vmin] font-medium text-[#89938c]">0/240</div>
        </div>
        <div className="mt-[3%] w-full flex min-h-[7vmin] items-center justify-center rounded-[2.5vmin] bg-[#00e87a] px-[2%] text-[1.6vmin] font-bold text-[#0d0d0d]">
          Send Connection Request
        </div>
        <div className="mt-[1.6%] text-[1.45vmin] font-semibold text-[#737f76]">Cancel</div>
        <div className="mt-auto w-full pb-[3%] pt-[2%] text-[1.25vmin] font-bold uppercase tracking-[.06em] text-[#77847a]">
          Sandbox preview · request not sent
        </div>
      </div>
    </div>
  );
}
