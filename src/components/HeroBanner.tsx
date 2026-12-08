import type { BannerConfig } from '../types';
import { LibrasHandsMark } from './UfrnLogo';

interface HeroBannerProps {
  totalSigns: number;
  banner: BannerConfig;
  onExploreClick: () => void;
}

function getBannerVideoEmbed(rawUrl: string): { type: 'iframe' | 'video'; src: string } | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const host = url.hostname.toLowerCase();

    if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${v}` };
      }
      const shorts = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/);
      if (shorts) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${shorts[1]}` };
      }
    }
    if (host === 'youtu.be') {
      const id = url.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }
    if (host === 'vimeo.com' || host === 'www.vimeo.com') {
      const vimeoId = url.pathname.replace(/^\//, '').split('/')[0];
      if (vimeoId && /^\d{5,15}$/.test(vimeoId)) {
        return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoId}` };
      }
    }
    return { type: 'video', src: url.toString() };
  } catch {
    return null;
  }
}

export function HeroBanner({ totalSigns, banner, onExploreClick }: HeroBannerProps) {
  const hasVideo = Boolean(banner.show_presenter && (banner.presenter_video || banner.presenter_video_url));
  const hasEmblem = Boolean(banner.show_emblem);
  const externalVideo = banner.presenter_video_url ? getBannerVideoEmbed(banner.presenter_video_url) : null;

  const leftColSpan =
    hasVideo && hasEmblem
      ? 'lg:col-span-6'
      : hasVideo || hasEmblem
        ? 'lg:col-span-9'
        : 'lg:col-span-12';

  return (
    <section className="relative overflow-hidden bg-gradient-to-r from-[#003366] via-[#0056B3] to-[#0070D2] text-white">
      {/* Subtle geometric background accents */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div className="absolute -left-24 -top-24 w-96 h-96 rounded-full bg-white/5" />
        <div className="absolute right-1/4 -bottom-32 w-[420px] h-[420px] rounded-full bg-white/5" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Copy Column */}
          <div className={`${leftColSpan} space-y-4`}>
            <p className="text-xs sm:text-sm font-medium text-blue-100 tracking-wide">
              Universidade Federal do Rio Grande do Norte · Portal de Acessibilidade
            </p>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl lg:text-4xl leading-tight text-balance">
              Aprenda e Consulte Sinais em Libras com o{' '}
              <span className="text-[#FACC15] italic">Dicionário da UFRN</span>
            </h1>
            <p className="text-base sm:text-lg text-blue-50 max-w-xl leading-relaxed">
              Acessibilidade, inclusão e conhecimento para todos! Explore o acervo em vídeo com busca alfabética e parâmetros linguísticos da Libras.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onExploreClick}
                className="px-5 py-2.5 rounded-lg bg-[#FACC15] text-[#002855] font-display font-bold text-sm hover:bg-yellow-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Consultar sinais A–Z
              </button>
              <span className="text-sm text-blue-100 font-mono-tabular">
                {totalSigns} sinais catalogados
              </span>
            </div>
          </div>

          {/* Center Video Player */}
          {hasVideo && (
            <div className="lg:col-span-3 flex justify-center">
              <div className="relative w-64 h-48 sm:w-72 sm:h-52 rounded-xl overflow-hidden border border-white/20 shadow-lg bg-slate-950">
                {banner.presenter_video ? (
                  <video
                    key={banner.presenter_video}
                    src={banner.presenter_video}
                    controls
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  >
                    Seu navegador não suporta vídeo MP4.
                  </video>
                ) : externalVideo?.type === 'iframe' ? (
                  <iframe
                    src={externalVideo.src}
                    title="Vídeo de apresentação em Libras"
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : externalVideo?.type === 'video' ? (
                  <video
                    key={externalVideo.src}
                    src={externalVideo.src}
                    controls
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : null}
              </div>
            </div>
          )}

          {/* Right Emblem Callout */}
          {hasEmblem && (
            <div className="lg:col-span-3 flex flex-col items-center lg:items-end text-center lg:text-right gap-3">
              <LibrasHandsMark className="w-20 h-20" />
              <div>
                <p className="font-display font-extrabold text-xl tracking-wide text-white">
                  {banner.emblem_title}
                </p>
                <p className="text-sm text-blue-100 max-w-[220px]">
                  {banner.emblem_subtitle}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
