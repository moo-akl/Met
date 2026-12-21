import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'ACTIVE REWARDS', tag: 'SAMPLE' },
  { time: 3000, text: 'ON THE VENUE PAGE', tag: 'ACTUAL APP' },
];

export function VenueRewards() {
  return (
    <CapturedVenueScreen
      capture="venue-reward"
      alt="Captured Met app venue screen showing sample active rewards."
      chapter="Rewards · 03 / 12"
      captionBeats={CAPTION_BEATS}
    />
  );
}
