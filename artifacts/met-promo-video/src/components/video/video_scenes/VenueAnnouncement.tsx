import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'VENUE ANNOUNCEMENTS', tag: 'SAMPLE' },
  { time: 3000, text: 'READ UPDATES HERE', tag: 'PREVIEW' },
];

export function VenueAnnouncement() {
  return (
    <CapturedVenueScreen
      capture="venue-announcement"
      alt="Captured Met app showing the sample announcements on the real venue page."
      chapter="Announcements · 02 / 12"
      captionBeats={CAPTION_BEATS}
      dark
    />
  );
}
