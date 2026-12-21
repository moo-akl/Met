import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'VISITORS LIST', tag: 'SAMPLE' },
  { time: 3000, text: 'SAMPLE COUNTS', tag: 'READ-ONLY' },
];

export function VenueVisitors() {
  return (
    <CapturedVenueScreen
      capture="venue-visitors-full"
      alt="Captured Met app Visitors leaderboard populated with sample profiles and preview-only counts."
      chapter="Visitors · 06 / 12"
      captionBeats={CAPTION_BEATS}
      dark
    />
  );
}
