import { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { ComponentType, ReactNode } from 'react';
import { useVideoPlayer } from '@/lib/video';
import { QuickDraftOpen } from './video_scenes/QuickDraftOpen';
import { QuickDraftParse } from './video_scenes/QuickDraftParse';
import { QuickDraftApply } from './video_scenes/QuickDraftApply';
import { InviteOpen } from './video_scenes/InviteOpen';
import { InviteSignIn } from './video_scenes/InviteSignIn';
import { InviteDetails } from './video_scenes/InviteDetails';
import { VenueProfile } from './video_scenes/VenueProfile';
import { VenueAnnouncement } from './video_scenes/VenueAnnouncement';
import { VenueRewards } from './video_scenes/VenueRewards';
import { VenueHomeMap } from './video_scenes/VenueHomeMap';
import { VenueCheckin } from './video_scenes/VenueCheckin';
import { VenueVisitors } from './video_scenes/VenueVisitors';
import { VenueEventsFeed } from './video_scenes/VenueEventsFeed';
import { VenueOwnerEvent } from './video_scenes/VenueOwnerEvent';
import { VenueOwnerInvitation } from './video_scenes/VenueOwnerInvitation';
import { VenueOwnerGuests } from './video_scenes/VenueOwnerGuests';
import { VenueGuestContact } from './video_scenes/VenueGuestContact';
import { VenueCommunityConnections } from './video_scenes/VenueCommunityConnections';

export const VIDEO_ASPECT_RATIO = '9:16';

export const SCENE_DURATIONS = {
  draft_open: 6000,
  draft_parse: 6000,
  draft_apply: 6000,
};

export const INVITE_PLAN_DURATIONS = {
  invite_open: 6000,
  invite_signin: 6000,
  invite_details: 6000,
};

export const VENUE_SHOWCASE_DURATIONS = {
  venue_profile: 6000,
  venue_announcement: 6000,
  venue_rewards: 6000,
  venue_home_map: 6000,
  venue_checkin: 6000,
  venue_visitors: 6000,
  venue_events_feed: 6000,
  venue_owner_event: 6000,
  venue_owner_invitation: 6000,
  venue_owner_guests: 6000,
  venue_guest_contact: 6000,
  venue_community_connections: 6000,
};

const QUICK_DRAFT_SCENES: Record<string, ComponentType> = {
  draft_open: QuickDraftOpen,
  draft_parse: QuickDraftParse,
  draft_apply: QuickDraftApply,
};

const INVITE_PLAN_SCENES: Record<string, ComponentType> = {
  invite_open: InviteOpen,
  invite_signin: InviteSignIn,
  invite_details: InviteDetails,
};

const VENUE_SHOWCASE_SCENES: Record<string, ComponentType> = {
  venue_profile: VenueProfile,
  venue_announcement: VenueAnnouncement,
  venue_rewards: VenueRewards,
  venue_home_map: VenueHomeMap,
  venue_checkin: VenueCheckin,
  venue_visitors: VenueVisitors,
  venue_events_feed: VenueEventsFeed,
  venue_owner_event: VenueOwnerEvent,
  venue_owner_invitation: VenueOwnerInvitation,
  venue_owner_guests: VenueOwnerGuests,
  venue_guest_contact: VenueGuestContact,
  venue_community_connections: VenueCommunityConnections,
};

const AUDIO_STARTS: Record<string, number> = {
  draft_open: 0,
  draft_parse: 6,
  draft_apply: 12,
  invite_open: 0,
  invite_signin: 6,
  invite_details: 12,
  venue_profile: 0,
  venue_announcement: 6,
  venue_rewards: 12,
  venue_home_map: 18,
  venue_checkin: 24,
  venue_visitors: 30,
  venue_events_feed: 36,
  venue_owner_event: 42,
  venue_owner_invitation: 48,
  venue_owner_guests: 54,
  venue_guest_contact: 60,
  venue_community_connections: 66,
};

const AUDIO_SEEK_EPSILON_SEC = 0.18;

function selectedClip(): 'quick-draft' | 'invite-plan' | 'venue-showcase' {
  if (typeof window === 'undefined') return 'quick-draft';
  const clip = new URLSearchParams(window.location.search).get('clip');
  if (clip === 'invite-plan') return 'invite-plan';
  if (clip === 'venue-showcase') return 'venue-showcase';
  return 'quick-draft';
}

const VENUE_CAPTURE_ASSETS = [
  'met-app-icon.png',
  'app-captures/venue-profile.png',
  'app-captures/venue-announcement.png',
  'app-captures/venue-reward.png',
  'app-captures/venue-home-map.png',
  'app-captures/venue-home-map-expanded.png',
  'app-captures/venue-checkin-open.png',
  'app-captures/venue-checkin-after.png',
  'app-captures/venue-visitors-full.png',
  'app-captures/venue-events-tab.png',
  'app-captures/venue-events-list.png',
  'app-captures/venue-gather-events.png',
  'app-captures/venue-community-connections-selected.png',
];

function VenueCaptureGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const assets = VENUE_CAPTURE_ASSETS.map((asset) => {
      const image = new Image();
      const source = `${import.meta.env.BASE_URL}images/${asset}`;

      return new Promise<void>((resolve) => {
        const finish = () => resolve();
        image.onerror = finish;
        image.onload = () => {
          if (typeof image.decode === 'function') {
            image.decode().then(finish).catch(finish);
          } else {
            finish();
          }
        };
        image.src = source;
        if (image.complete) finish();
      });
    });

    Promise.all(assets).then(() => {
      if (!cancelled) setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  return ready
    ? <>{children}</>
    : <div className="h-full w-full bg-[#102f24]" aria-hidden="true" />;
}

export default function VideoTemplate({ muted = false }: { muted?: boolean } = {}) {
  const clip = selectedClip();

  if (clip === 'venue-showcase') {
    return (
      <VenueCaptureGate>
        <VideoPlayback clip={clip} muted={muted} />
      </VenueCaptureGate>
    );
  }

  return <VideoPlayback clip={clip} muted={muted} />;
}

function VideoPlayback({
  clip,
  muted,
}: {
  clip: 'quick-draft' | 'invite-plan' | 'venue-showcase';
  muted: boolean;
}) {
  const inFrame = typeof window !== 'undefined' && window.self !== window.top;
  const durations = clip === 'invite-plan'
    ? INVITE_PLAN_DURATIONS
    : clip === 'venue-showcase'
      ? VENUE_SHOWCASE_DURATIONS
      : SCENE_DURATIONS;
  const scenes = clip === 'invite-plan'
    ? INVITE_PLAN_SCENES
    : clip === 'venue-showcase'
      ? VENUE_SHOWCASE_SCENES
      : QUICK_DRAFT_SCENES;
  const { currentSceneKey } = useVideoPlayer({ durations, loop: true });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const SceneComponent = scenes[currentSceneKey];

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = clip === 'venue-showcase' ? 0.9 : 0.38;
    const targetTime = AUDIO_STARTS[currentSceneKey] ?? 0;
    if (Math.abs(audio.currentTime - targetTime) > AUDIO_SEEK_EPSILON_SEC) {
      audio.currentTime = targetTime;
    }
    audio.play().catch(() => {});
  }, [currentSceneKey]);

  return (
    <div className="w-full h-full flex items-center justify-center bg-[#102f24]">
      <div
        className="relative overflow-hidden bg-[#f4f0e4] text-[#173b2d]"
        style={{
          aspectRatio: VIDEO_ASPECT_RATIO.replace(':', ' / '),
          width: inFrame ? 'min(100vw, calc((100dvh - 52px) * 9 / 16))' : 'min(100vw, calc(100dvh * 9 / 16))',
          height: inFrame ? 'min(calc(100dvh - 52px), calc(100vw * 16 / 9))' : 'min(100dvh, calc(100vw * 16 / 9))',
        }}
      >
        <div className="film-grain absolute inset-0 pointer-events-none z-40" />
        <AnimatePresence mode="sync">
          {SceneComponent && <SceneComponent key={currentSceneKey} />}
        </AnimatePresence>
        <audio
          ref={audioRef}
          src={`${import.meta.env.BASE_URL}audio/${clip === 'venue-showcase' ? 'venue_composite_audio.mp3' : 'bg_music.mp3'}`}
          preload="auto"
          autoPlay
          muted={muted}
        />
      </div>
    </div>
  );
}
