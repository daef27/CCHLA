import { Film, Hand, Play, Star } from 'lucide-react';
import { useState } from 'react';
import { extractConfiguracoesMao, type Sinal } from '../types';

interface SignCardProps {
  sinal: Sinal;
  cmImages?: Record<string, string>;
  onSelect: (sinal: Sinal) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (id: number) => void;
}

export function SignCard({
  sinal,
  cmImages = {},
  onSelect,
  isFavorite = false,
  onToggleFavorite,
}: SignCardProps) {
  const [imgError, setImgError] = useState(false);
  const hasVideo = Boolean(sinal.video_arquivo || sinal.video_url);
  const showPhoto = Boolean(sinal.imagem_thumb && !imgError);
  const detectedCMs = extractConfiguracoesMao(sinal.configuracao_mao);
  const customMatchedKey = sinal.configuracao_mao
    ? Object.keys(cmImages).find(
        (key) =>
          key.length > 1 &&
          sinal.configuracao_mao!.toLowerCase().includes(key.toLowerCase()),
      )
    : undefined;
  const cmImageSrc =
    sinal.imagem_cm ||
    detectedCMs.map((code) => cmImages[code]).find(Boolean) ||
    (customMatchedKey ? cmImages[customMatchedKey] : null) ||
    null;

  return (
    <article className="group bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-[#0056B3]/40 transition-all duration-150 flex flex-col overflow-hidden">
      {/* Top Navy/Blue Card Title Bar */}
      <div className="bg-[#004A99] group-hover:bg-[#003D80] transition-colors px-3 py-2 flex items-center justify-between gap-2">
        <span className="w-7 shrink-0" aria-hidden="true" />
        <h3 className="font-display font-bold text-sm sm:text-base text-white tracking-wide truncate text-center flex-1">
          {sinal.nome}
        </h3>
        {onToggleFavorite ? (
          <button
            type="button"
            onClick={() => onToggleFavorite(sinal.id)}
            aria-pressed={isFavorite}
            aria-label={isFavorite ? `Remover ${sinal.nome} dos favoritos` : `Favoritar ${sinal.nome}`}
            title={isFavorite ? 'Remover dos favoritos' : 'Favoritar sinal'}
            className="w-7 h-7 rounded-md inline-flex items-center justify-center text-white/80 hover:text-[#FACC15] hover:bg-white/10 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Star
              className={`w-4 h-4 ${isFavorite ? 'fill-[#FACC15] text-[#FACC15]' : ''}`}
              aria-hidden="true"
            />
          </button>
        ) : (
          <span className="w-7 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Interactive Media Preview Button */}
      <button
        type="button"
        onClick={() => onSelect(sinal)}
        aria-label={`Abrir sinal ${sinal.nome} em Libras`}
        className="flex-1 flex flex-col text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0056B3]"
      >
        <div className="relative w-full aspect-[4/3] bg-slate-100 overflow-hidden">
          {showPhoto ? (
            <img
              src={sinal.imagem_thumb!}
              alt={`Demonstração do sinal ${sinal.nome} em Libras`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-200"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#EEF4FA] via-[#F8FAFC] to-[#E2ECF7] flex flex-col items-center justify-center p-4 text-center">
              <div className="w-14 h-14 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#004A99] font-display font-extrabold text-2xl shadow-xs mb-2 overflow-hidden">
                {cmImageSrc ? (
                  <img
                    src={cmImageSrc}
                    alt={`Configuração de Mão de ${sinal.nome}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <span>{sinal.letra_inicial}</span>
                )}
              </div>
              <span className="text-xs font-medium text-slate-600 line-clamp-1">
                {sinal.configuracao_mao || 'Guia linguístico em Libras'}
              </span>
            </div>
          )}

          {/* Video Play Overlay */}
          {hasVideo && (
            <div className="absolute inset-0 bg-slate-900/10 group-hover:bg-slate-900/20 transition-colors flex items-center justify-center">
              <span className="w-11 h-11 rounded-full bg-slate-900/80 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
              </span>
            </div>
          )}

          {!hasVideo && showPhoto && (
            <div className="absolute inset-0 bg-slate-900/5 group-hover:bg-slate-900/15 transition-colors flex items-center justify-center">
              <span className="w-11 h-11 rounded-full bg-slate-900/75 text-white flex items-center justify-center shadow-md">
                <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
              </span>
            </div>
          )}
        </div>

        {/* Description & Unboxed Category Metadata */}
        <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5 bg-white">
          <div className="space-y-1.5">
            <p className="text-sm text-slate-700 text-center leading-snug line-clamp-2">
              {sinal.descricao}
            </p>
            {sinal.configuracao_mao && (
              <p
                title={`Configuração de Mão (CM): ${sinal.configuracao_mao}`}
                className="text-[11px] text-[#003366]/80 font-medium flex items-center justify-center gap-1 line-clamp-1"
              >
                <Hand className="w-3 h-3 text-[#0056B3] shrink-0" aria-hidden="true" />
                <span className="truncate">CM: {sinal.configuracao_mao}</span>
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-xs font-medium text-slate-500">
            <span className="text-[#004A99] font-semibold truncate">{sinal.categoria}</span>
            {cmImageSrc ? (
              <>
                <span aria-hidden="true">·</span>
                <img
                  src={cmImageSrc}
                  alt="CM"
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded object-contain bg-white border border-slate-200 p-0.5"
                />
              </>
            ) : detectedCMs.length > 0 ? (
              <>
                <span aria-hidden="true">·</span>
                <span>CM {detectedCMs[0]}</span>
              </>
            ) : null}
            {hasVideo && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  Vídeo
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-mono-tabular">
              <Star
                className={`w-3.5 h-3.5 ${
                  (sinal.total_avaliacoes ?? 0) > 0
                    ? 'fill-[#FACC15] text-[#EAB308]'
                    : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              {(sinal.total_avaliacoes ?? 0) > 0 && sinal.media_nota != null ? (
                <span className="text-slate-700 font-semibold">
                  {Number(sinal.media_nota).toFixed(1)} ({sinal.total_avaliacoes})
                </span>
              ) : (
                <span className="text-slate-400">Avaliar</span>
              )}
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}
