import { useEffect, useState } from 'react';
import VideoTemplate from './VideoTemplate';

type Clip = 'quick-draft' | 'invite-plan' | 'venue-showcase';

function readClip(): Clip {
  const clip = new URLSearchParams(window.location.search).get('clip');
  if (clip === 'invite-plan') return 'invite-plan';
  if (clip === 'venue-showcase') return 'venue-showcase';
  return 'quick-draft';
}

export default function VideoWithControls() {
  const isIframed = typeof window !== 'undefined' && window.self !== window.top;
  const [clip, setClip] = useState<Clip>(() => readClip());
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const syncFromUrl = () => setClip(readClip());
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    setMuted(false);
  }, [clip]);

  const selectClip = (next: Clip) => {
    const url = new URL(window.location.href);
    if (next === 'quick-draft') url.searchParams.delete('clip');
    else url.searchParams.set('clip', next);
    window.history.pushState({}, '', url);
    setClip(next);
  };

  // The direct route is the clean film surface used by the recorder/export.
  if (!isIframed) return <VideoTemplate key={clip} />;

  return (
    <main className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#102f24]">
      <nav
        className="clip-selector relative z-50 flex h-[52px] shrink-0 items-center justify-center gap-2 border-b border-white/10 bg-[#102f24] px-3"
        aria-label="Choose a Met short film"
      >
        <span className="mr-1 hidden text-[11px] font-extrabold uppercase tracking-[.13em] text-[#a8c3aa] sm:inline">
          Met films
        </span>
        <button
          type="button"
          onClick={() => selectClip('quick-draft')}
          aria-pressed={clip === 'quick-draft'}
          className={`rounded-full px-3.5 py-2 text-[11px] font-bold transition-colors ${
            clip === 'quick-draft'
              ? 'bg-[#3dcc44] text-[#173b2d]'
              : 'bg-white/8 text-white/70 hover:bg-white/15 hover:text-white'
          }`}
        >
          01&nbsp; Quick Draft
        </button>
        <button
          type="button"
          onClick={() => selectClip('invite-plan')}
          aria-pressed={clip === 'invite-plan'}
          className={`rounded-full px-3.5 py-2 text-[11px] font-bold transition-colors ${
            clip === 'invite-plan'
              ? 'bg-[#3dcc44] text-[#173b2d]'
              : 'bg-white/8 text-white/70 hover:bg-white/15 hover:text-white'
          }`}
        >
          03&nbsp; Plan invite
        </button>
        <button
          type="button"
          onClick={() => selectClip('venue-showcase')}
          aria-pressed={clip === 'venue-showcase'}
          className={`rounded-full px-3.5 py-2 text-[11px] font-bold transition-colors ${
            clip === 'venue-showcase'
              ? 'bg-[#3dcc44] text-[#173b2d]'
              : 'bg-white/8 text-white/70 hover:bg-white/15 hover:text-white'
          }`}
        >
          05&nbsp; For venues
        </button>
        {clip === 'venue-showcase' && (
          <>
            <button
              type="button"
              onClick={() => setMuted((value) => !value)}
              aria-pressed={muted}
              aria-label={muted ? 'Unmute film audio' : 'Mute film audio'}
              title={muted ? 'Unmute film audio' : 'Mute film audio'}
              className="flex h-[34px] w-[36px] shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/8 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true" fill="none">
                <path d="M3 8v4h3l4 3V5L6 8H3Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.4" />
                {muted ? (
                  <path d="m13 8 4 4m0-4-4 4" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
                ) : (
                  <path d="M13 7a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10" stroke="currentColor" strokeLinecap="round" strokeWidth="1.3" />
                )}
              </svg>
            </button>
            <a
              href={`${import.meta.env.BASE_URL}videos/venue-showcase-tiktok.mp4`}
              download="met-venue-showcase-tiktok.mp4"
              aria-label="Download the Met venue showcase as an MP4"
              title="Download the venue showcase MP4"
              className="flex h-[34px] w-[36px] shrink-0 items-center justify-center rounded-full border border-[#3dcc44]/60 bg-[#173b2d] text-[#baf5af] transition-colors hover:bg-[#27513a] hover:text-white sm:w-auto sm:gap-2 sm:px-3.5"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden="true" fill="none">
                <path d="M10 2.5v9m0 0 3.4-3.4M10 11.5 6.6 8.1M3.5 13.2v2.3c0 1 .8 1.8 1.8 1.8h9.4c1 0 1.8-.8 1.8-1.8v-2.3" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" />
              </svg>
              <span className="hidden text-[11px] font-bold sm:inline">Download MP4</span>
            </a>
          </>
        )}
      </nav>
      <div className="min-h-0 flex-1">
        <VideoTemplate key={clip} muted={muted} />
      </div>
    </main>
  );
}
