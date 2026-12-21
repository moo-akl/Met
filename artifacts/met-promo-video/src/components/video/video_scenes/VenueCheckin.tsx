import { useState } from 'react';
import { useSceneTimer } from '@/lib/video';
import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

export function VenueCheckin() {
  const [phase, setPhase] = useState(0);
  useSceneTimer([{ time: 3000, callback: () => setPhase(1) }]);

  const captures = [
    {
      name: 'venue-checkin-open',
      alt: 'Actual Met venue profile in the local sandbox, showing the open-mode Check in here action before a guest checks in.',
      chapter: 'Guest check-in · 05 / 12',
      captionBeats: [{ time: 0, text: 'CHECK IN HERE', tag: 'SANDBOX' }],
    },
    {
      name: 'venue-checkin-after',
      alt: 'Actual Met Guestbook screen after the sandbox check-in response, showing the newly available Sign the guestbook action and sample entries.',
      chapter: 'Check-in result · 05 / 12',
      captionBeats: [{ time: 0, text: 'GUESTBOOK ACCESS', tag: 'MOCK · NO VISIT' }],
    },
  ];
  const current = captures[phase];

  return (
    <CapturedVenueScreen
      capture={current.name}
      alt={current.alt}
      chapter={current.chapter}
      captionBeats={current.captionBeats as VenueCaptionBeat[]}
    />
  );
}
