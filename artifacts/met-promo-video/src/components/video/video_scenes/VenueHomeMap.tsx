import { CapturedVenueScreen, type VenueCaptionBeat, type VenueCaptureBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'NEARBY VENUES', tag: 'SAMPLE MAP' },
  { time: 3000, text: 'BROWSE THE MAP', tag: '4 SAMPLE PINS' },
];

const CAPTURE_BEATS: VenueCaptureBeat[] = [
  {
    time: 0,
    capture: 'venue-home-map',
    alt: 'Actual Met Home screen from the read-only store demo, showing the New York sample map and four colored venue pins.',
  },
  {
    time: 3000,
    capture: 'venue-home-map-expanded',
    alt: 'Actual Met Home screen with Explore map expanded, showing four sample venue pins and the New York City sample disclosure.',
  },
];

export function VenueHomeMap() {
  return (
    <CapturedVenueScreen
      capture="venue-home-map"
      alt="Actual Met Home screen with New York City sample venue pins."
      captureBeats={CAPTURE_BEATS}
      chapter="Home map · 04 / 12"
      captionBeats={CAPTION_BEATS}
      dark
    />
  );
}
