import { copy } from '@/data/language';

const base = import.meta.env.BASE_URL;

export default function Slide15() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-forest text-paper">
      <div className="absolute inset-y-0 right-0 w-[42vw] bg-primary" />
      <div className="relative z-10 flex h-full items-center justify-between gap-[5vw] px-[8vw] py-[8vh]">
        <div className="max-w-[42vw]">
          <p className="text-[1.6vw] font-semibold uppercase tracking-[0.12em] text-[#c9f3d3]">
            {copy('Met venue showcase', 'Met para locales')}
          </p>
          <h2 className="mt-[2.2vh] font-display text-[4.5vw] font-bold leading-[1.05] tracking-[-0.04em]">
            {copy('See the guest experience in action.', 'Descubre la experiencia de tus visitantes.')}
          </h2>
          <p className="mt-[3vh] max-w-[39vw] text-[2vw] leading-[1.45] text-white/85">
            {copy(
              'The accompanying video follows a venue page from map discovery to check-in, visitors, and Events. The video file is shared separately with this presentation.',
              'El video que acompaña esta presentación muestra una página del local, el mapa, el registro de visitas y los eventos. El archivo de video se comparte por separado.',
            )}
          </p>
          <p className="mt-[3vh] inline-flex rounded-full bg-white/10 px-[1.3vw] py-[0.8vh] text-[1.6vw] font-semibold tracking-[0.04em]">
            {copy('Venue showcase video · shared separately', 'Video del local · se comparte por separado')}
          </p>
        </div>
        <div className="relative w-[29vw] rotate-[1deg] rounded-[1.6vw] border-[0.5vw] border-paper bg-paper p-[0.35vw] shadow-[0_2vw_6vw_rgba(0,0,0,0.28)]">
          <img
            src={`${base}media/met-venue-video-preview.jpg`}
            crossOrigin="anonymous"
            className="h-[72vh] w-full rounded-[1.1vw] object-cover"
            alt="Still from the Met venue showcase video showing a sample venue page with announcements and rewards"
          />
          <span className="absolute left-[1vw] top-[1vw] rounded-full bg-forest px-[0.9vw] py-[0.55vh] text-[1.6vw] font-semibold uppercase tracking-[0.08em] text-paper">
            {copy('Video preview', 'Vista previa del video')}
          </span>
        </div>
      </div>
    </div>
  );
}
