import { useState } from 'react';
import { useSceneTimer } from '@/lib/video';
import { VenueSandboxFrame, type SandboxCaptionBeat } from './VenueSandboxFrame';

const CAPTION_BEATS: SandboxCaptionBeat[] = [
  { time: 0, text: 'VENUE GUESTS', tag: 'SAMPLE LIST' },
  { time: 3000, text: 'CONNECTION REQUEST', tag: 'SAMPLE · NOT A CHAT' },
];

const GUESTS = [
  { name: 'Maya Chen', visits: 8, lastSeen: 'today', qr: '6 of 8 visits', bio: 'Coffee, neighborhood walks, and good conversation.' },
  { name: 'Leo Martin', visits: 5, lastSeen: 'yesterday', qr: 'nearby only', bio: 'Always looking for a good patio.' },
  { name: 'Priya Shah', visits: 3, lastSeen: '4d ago', qr: '2 of 3 visits', bio: 'Live music and small local places.' },
  { name: 'Nico Alvarez', visits: 2, lastSeen: '1w ago', qr: 'nearby only', bio: 'Here for the coffee and the company.' },
];

export function VenueOwnerGuests() {
  const [profileOpen, setProfileOpen] = useState(false);
  useSceneTimer([{ time: 3000, callback: () => setProfileOpen(true) }]);

  return (
    <VenueSandboxFrame
      chapter="Guests & profiles · 10 / 12"
      captionBeats={CAPTION_BEATS}
      dark
    >
      {profileOpen ? <GuestProfile /> : <GuestList />}
    </VenueSandboxFrame>
  );
}

function SampleBadge() {
  return (
    <span className="rounded-full bg-[#e8f5e5] px-[2vmin] py-[.85vmin] text-[1.35vmin] font-extrabold uppercase tracking-[.08em] text-[#287536]">
      Sample sandbox
    </span>
  );
}

function GuestList() {
  return (
    <div className="flex h-full flex-col bg-[#fafaf8]">
      <header className="flex shrink-0 items-center gap-[3%] border-b border-[#e4e5df] px-[5%] py-[3.5%]">
        <span className="text-[4vmin] leading-none text-[#34433b]">‹</span>
        <div className="flex-1 text-[2.7vmin] font-bold">Guests</div>
        <SampleBadge />
      </header>
      <div className="grid shrink-0 grid-cols-3 gap-[1.5%] px-[5%] pt-[3%]">
        {['All time', 'This month', 'This week'].map((period, index) => (
          <div key={period} className={`flex min-h-[5.6vmin] items-center justify-center rounded-full border text-[1.43vmin] font-semibold ${index === 0 ? 'border-[#00c96d] bg-[#eafff4] text-[#137245]' : 'border-[#dedfd9] text-[#79837b]'}`}>
            {period}
          </div>
        ))}
      </div>
      <div className="mx-[5%] mt-[2.5%] flex min-h-[6.3vmin] items-center rounded-[2.2vmin] border border-[#e2e4dd] bg-white px-[3%] text-[1.6vmin] text-[#7b867d]">
        Search guests…
      </div>
      <div className="px-[5%] pt-[2.8%] text-[1.52vmin] font-semibold text-[#77827a]">
        4 guests checked in · sample
      </div>
      <div className="min-h-0 flex-1 px-[4.7%] pt-[1%]">
        {GUESTS.map((guest, index) => (
          <div key={guest.name} className="flex min-h-[11.2vmin] items-center gap-[2.5%] border-b border-[#e5e5e0]">
            <div className="w-[4vmin] shrink-0 text-center text-[1.45vmin] font-bold text-[#8b948d]">#{index + 1}</div>
            <div className="flex h-[7vmin] w-[7vmin] shrink-0 items-center justify-center rounded-full bg-[#e8f3e4] text-[2.6vmin] font-bold text-[#287536]">
              {guest.name.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[1.9vmin] font-bold">{guest.name}</div>
              <div className="mt-[.4%] text-[1.42vmin] text-[#747e76]">{guest.visits} visits · {guest.lastSeen}</div>
              <div className="mt-[.35%] text-[1.35vmin] font-semibold text-[#287536]">
                {guest.qr === 'nearby only' ? 'Nearby only' : `Scanned QR · ${guest.qr}`}
              </div>
            </div>
            <span className="text-[3vmin] text-[#929b93]">›</span>
          </div>
        ))}
      </div>
      <div className="shrink-0 px-[5%] pb-[3%] pt-[1%] text-center text-[1.35vmin] font-semibold uppercase tracking-[.07em] text-[#829087]">
        Demo profiles · no requests sent
      </div>
    </div>
  );
}

function GuestProfile() {
  const guest = GUESTS[0];
  return (
    <div className="flex h-full flex-col bg-[#fafaf8]">
      <header className="relative flex h-[8%] shrink-0 items-center justify-center border-b border-[#e4e5df]">
        <div className="h-[.55vmin] w-[9vmin] rounded-full bg-[#d5d7d1]" />
        <span className="absolute right-[5%] top-[25%] text-[2.5vmin] text-[#6d786f]">×</span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-hidden px-[7%] pt-[5%] text-center">
        <div className="flex h-[14vmin] w-[14vmin] shrink-0 items-center justify-center rounded-full bg-[#e7efe3] text-[5.8vmin] font-bold text-[#287536]">M</div>
        <div className="mt-[2.3%] text-[2.7vmin] font-bold">{guest.name}</div>
        <div className="mt-[1.2%] text-[1.55vmin] text-[#758177]">
          {guest.visits} visits · Last seen {guest.lastSeen}
        </div>
        <div className="mt-[1.5%] rounded-full bg-[#eef5ea] px-[2vmin] py-[.8vmin] text-[1.3vmin] font-extrabold uppercase tracking-[.07em] text-[#377542]">
          Sample profile · sandbox
        </div>
        <div className="mt-[2%] rounded-full bg-[#eafff1] px-[2.2vmin] py-[.9vmin] text-[1.35vmin] font-bold text-[#158048]">
          Scanned QR code · {guest.qr}
        </div>
        <div className="mt-[3%] max-w-[90%] text-[1.75vmin] leading-snug text-[#59655d]">{guest.bio}</div>
        <div className="mt-[3%] flex flex-wrap justify-center gap-[1.2vmin]">
          {['Coffee', 'Neighborhoods', 'Live music'].map((interest) => (
            <span key={interest} className="rounded-full border border-[#d6e8d1] bg-[#f0f8ed] px-[2vmin] py-[.8vmin] text-[1.35vmin] font-semibold text-[#2a7540]">
              {interest}
            </span>
          ))}
        </div>
        <div className="mt-auto w-full pb-[5%] pt-[3%]">
          <div className="flex min-h-[7.2vmin] items-center justify-center rounded-[2.5vmin] bg-[#00e87a] px-[3%] text-[1.75vmin] font-bold text-[#0d0d0d]">
            Send Connection Request
          </div>
          <div className="mt-[2%] text-[1.32vmin] leading-snug text-[#78837b]">
            A request starts contact. Messaging is not shown before acceptance.
          </div>
        </div>
      </div>
    </div>
  );
}
