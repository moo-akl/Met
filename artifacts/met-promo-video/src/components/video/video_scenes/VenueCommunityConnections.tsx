import { CapturedVenueScreen, type VenueCaptionBeat } from './CapturedVenueScreen';

const CAPTION_BEATS: VenueCaptionBeat[] = [
  { time: 0, text: 'INVITE CONNECTIONS', tag: 'SAMPLE' },
  { time: 3000, text: 'COMMUNITY PLAN', tag: 'SAMPLE · SEPARATE' },
];

export function VenueCommunityConnections() {
  return (
    <CapturedVenueScreen
      capture="venue-community-connections-selected"
      alt="Actual Met community event form with its real Invite Connections picker open and one sample connection selected locally."
      chapter="Community invites · 12 / 12"
      captionBeats={CAPTION_BEATS}
      dark
    />
  );
}
