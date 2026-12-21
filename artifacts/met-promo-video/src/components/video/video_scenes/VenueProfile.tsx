import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'YOUR VENUE, UP CLOSE', tag: 'SAMPLE' },
  { time: 3000, text: 'ACTUAL APP PAGE', tag: 'READ-ONLY' },
];

export function VenueProfile() {
  return (
    <CapturedVenueScreen
      capture="venue-profile"
      alt="Captured Met app venue profile for the sample Sunroom Café, with its sample-community notice and announcements."
      chapter="Venue profile · 01 / 12"
      captionBeats={CAPTION_BEATS}
    />
  );
}
