import { useState } from 'react';
import { useSceneTimer } from '@/lib/video';
import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'THE EVENTS TAB', tag: 'SAMPLE FEED' },
  { time: 3000, text: 'EVENT CARDS', tag: 'SAMPLE' },
];

export function VenueEventsFeed() {
  const [capture, setCapture] = useState('venue-events-tab');
  useSceneTimer([{ time: 3000, callback: () => setCapture('venue-events-list') }]);

  return (
    <CapturedVenueScreen
      capture={capture}
      alt={
        capture === 'venue-events-tab'
          ? 'Captured Met app Events tab showing the actual sample event feed.'
          : 'Captured Met app Events tab scrolled to sample venue and community event cards.'
      }
      chapter="Events tab · 07 / 12"
      captionBeats={CAPTION_BEATS}
    />
  );
}
