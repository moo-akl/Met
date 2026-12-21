import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'CREATE EVENTS', tag: 'OWNER FLOW' },
  { time: 2000, text: 'INVITE PAST VISITORS', tag: 'INVITATION ONLY' },
  { time: 4000, text: 'SHARE EVENT LINKS', tag: 'SOCIAL APPS' },
];

export function VenueOwnerEvent() {
  return (
    <CapturedVenueScreen
      capture="venue-gather-events"
      alt="Captured Met app Gather tab for the sample venue, showing its sample event cards."
      chapter="Gather for venues · 08 / 12"
      captionBeats={CAPTION_BEATS}
      dark
    />
  );
}
