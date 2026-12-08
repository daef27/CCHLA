import { ArrowLeft, Calendar, ExternalLink, Film, Hand, MapPin, MessageSquare, Move, Repeat, Send, Star } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { type Avaliacao, extractConfiguracoesMao, type Sinal } from '../types';
import { SignCard } from './SignCard';

interface SignDetailViewProps {
  sinal: Sinal;
  relatedSigns: Sinal[];
  cmImages?: Record<string, string>;
  onBack: () => void;
  onSelectSign: (sinal: Sinal) => void;
  onFilterByCM?: (cm: string) => void;
  favoriteIds?: number[];
  onToggleFavorite?: (id: number) => void;
  onReviewSubmitted?: () => void;
}

function getEmbedUrl(rawUrl: string): { type: 'iframe' | 'video'; src: string } | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

    const host = url.hostname.toLowerCase();
    // YouTube
    if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${v}` };
      }
      const shortsMatch = url.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/);
      if (shortsMatch) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${shortsMatch[1]}` };
      }
    }
    if (host === 'youtu.be') {
      const id = url.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { type: 'iframe', src: `https://www.youtube-nocookie.com/embed/${id}` };
      }
    }
    // Vimeo
    if (host === 'vimeo.com' || host === 'www.vimeo.com') {
      const vimeoId = url.pathname.replace(/^\//, '').split('/')[0];
      if (vimeoId && /^\d{5,15}$/.test(vimeoId)) {
        return { type: 'iframe', src: `https://player.vimeo.com/video/${vimeoId}` };
      }
    }
    // Direct MP4/WebM URL
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url.pathname)) {
      return { type: 'video', src: url.toString() };
    }
    return null;
  } catch {
    return null;
  }
}

export function SignDetailView({
  sinal,
  relatedSigns,
  cmImages = {},
  onBack,
  onSelectSign,
  onFilterByCM,
  favoriteIds = [],
  onToggleFavorite,
  onReviewSubmitted,
}: SignDetailViewProps) {
  const isFavorite = favoriteIds.includes(sinal.id);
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
  const matchedCmKey =
    (cmImageSrc
      ? Object.entries(cmImages).find(([, imgPath]) => imgPath === cmImageSrc)?.[0]
      : undefined) ||
    customMatchedKey ||
    detectedCMs[0] ||
    '';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loopVideo, setLoopVideo] = useState(true);

  // Ratings & reviews state
  const [mediaNota, setMediaNota] = useState<number | null>(sinal.media_nota ?? null);
  const [totalAvaliacoes, setTotalAvaliacoes] = useState<number>(sinal.total_avaliacoes ?? 0);
  const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [selectedNota, setSelectedNota] = useState<number>(5);
  const [hoverNota, setHoverNota] = useState<number>(0);
  const [autorInput, setAutorInput] = useState('');
  const [comentarioInput, setComentarioInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadReviews = useCallback(async (signId: number) => {
    setLoadingReviews(true);
    try {
      const res = await fetch(`/api/sinais/${signId}/avaliacoes`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        media_nota: number | null;
        total_avaliacoes: number;
        avaliacoes: Avaliacao[];
      };
      setMediaNota(data.media_nota ?? null);
      setTotalAvaliacoes(data.total_avaliacoes ?? 0);
      setAvaliacoes(data.avaliacoes || []);
    } catch {
      // Keep current values
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => {
    setMediaNota(sinal.media_nota ?? null);
    setTotalAvaliacoes(sinal.total_avaliacoes ?? 0);
    setReviewFeedback(null);
    void loadReviews(sinal.id);
  }, [sinal.id, sinal.media_nota, sinal.total_avaliacoes, loadReviews]);

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    setReviewFeedback(null);
    try {
      const res = await fetch(`/api/sinais/${sinal.id}/avaliacoes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nota: selectedNota,
          autor: autorInput.trim(),
          comentario: comentarioInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        avaliacao?: Avaliacao;
        media_nota?: number | null;
        total_avaliacoes?: number;
        error?: string;
      };
      if (!res.ok || !data.avaliacao) {
        setReviewFeedback({ type: 'error', message: data.error || 'Erro ao enviar avaliação.' });
        return;
      }
      setAvaliacoes((prev) => [data.avaliacao!, ...prev]);
      setMediaNota(data.media_nota ?? selectedNota);
      setTotalAvaliacoes(data.total_avaliacoes ?? totalAvaliacoes + 1);
      setAutorInput('');
      setComentarioInput('');
      setSelectedNota(5);
      setReviewFeedback({ type: 'success', message: 'Sua nota e avaliação foram registradas!' });
      onReviewSubmitted?.();
    } catch {
      setReviewFeedback({ type: 'error', message: 'Falha de conexão ao enviar avaliação.' });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const externalPlayer = sinal.video_url ? getEmbedUrl(sinal.video_url) : null;
  const formattedDate = (() => {
    const d = new Date(sinal.data_cadastro);
    if (Number.isNaN(d.getTime())) return sinal.data_cadastro;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  })();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 text-sm font-semibold text-[#003366] hover:bg-[#EEF4FA] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Voltar para o dicionário</span>
        </button>

        {onToggleFavorite && (
          <button
            type="button"
            onClick={() => onToggleFavorite(sinal.id)}
            aria-pressed={isFavorite}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
              isFavorite
                ? 'bg-[#FFFBEB] border-[#FACC15] text-[#003366]'
                : 'bg-white border-slate-200 text-[#003366] hover:bg-[#EEF4FA]'
            }`}
          >
            <Star
              className={`w-4 h-4 ${isFavorite ? 'fill-[#FACC15] text-[#EAB308]' : 'text-[#0056B3]'}`}
              aria-hidden="true"
            />
            <span>{isFavorite ? 'Favoritado' : 'Favoritar sinal'}</span>
          </button>
        )}
      </div>

      {/* Main 2-Column Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Video Player Stage */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="bg-[#003366] text-white px-5 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <Film className="w-5 h-5 text-[#FACC15]" aria-hidden="true" />
              <span className="font-display font-bold text-sm sm:text-base">
                Demonstração em Vídeo — {sinal.nome}
              </span>
            </div>
            <span className="font-mono-tabular text-xs text-blue-100">
              ID #{String(sinal.id).padStart(3, '0')}
            </span>
          </div>

          <div className="bg-slate-950 aspect-[4/3] w-full flex items-center justify-center relative">
            {/* Top-left Libras letter / CM image overlay (only when image is configured in Admin) */}
            {cmImageSrc && (
              onFilterByCM && matchedCmKey ? (
                <button
                  type="button"
                  onClick={() => onFilterByCM(matchedCmKey)}
                  title="Filtrar sinais por esta letra de Libras / formato de mão"
                  aria-label="Filtrar sinais por esta letra de Libras ou formato de mão"
                  className="absolute top-3 left-3 z-10 cursor-pointer group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15]"
                >
                  <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-xl bg-white/95 border-2 border-[#003366] group-hover:border-[#0056B3] shadow-lg overflow-hidden flex flex-col transition-transform group-hover:scale-105">
                    <div className="flex-1 p-1 flex items-center justify-center overflow-hidden">
                      <img
                        src={cmImageSrc}
                        alt="Foto da letra de Libras / Configuração de Mão"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="bg-[#003366] group-hover:bg-[#0056B3] text-white text-[10px] font-display font-bold text-center py-0.5 px-1 tracking-wide truncate transition-colors">
                      CM
                    </span>
                  </div>
                </button>
              ) : (
                <div className="absolute top-3 left-3 z-10 pointer-events-none">
                  <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-xl bg-white/95 border-2 border-[#003366] shadow-lg overflow-hidden flex flex-col">
                    <div className="flex-1 p-1 flex items-center justify-center overflow-hidden">
                      <img
                        src={cmImageSrc}
                        alt="Foto da letra de Libras / Configuração de Mão"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="bg-[#003366] text-white text-[10px] font-display font-bold text-center py-0.5 px-1 tracking-wide truncate">
                      CM
                    </span>
                  </div>
                </div>
              )
            )}

            {sinal.video_arquivo ? (
              <video
                ref={videoRef}
                key={sinal.video_arquivo}
                src={sinal.video_arquivo}
                poster={sinal.imagem_thumb || undefined}
                controls
                loop={loopVideo}
                playsInline
                preload="metadata"
                onLoadedMetadata={() => {
                  if (videoRef.current) videoRef.current.playbackRate = playbackRate;
                }}
                className="w-full h-full object-contain"
              >
                Seu navegador não suporta reprodução de vídeo MP4.
              </video>
            ) : externalPlayer?.type === 'iframe' ? (
              <iframe
                src={externalPlayer.src}
                title={`Vídeo do sinal ${sinal.nome}`}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : externalPlayer?.type === 'video' ? (
              <video
                ref={videoRef}
                key={externalPlayer.src}
                src={externalPlayer.src}
                controls
                loop={loopVideo}
                playsInline
                preload="metadata"
                className="w-full h-full object-contain"
              />
            ) : sinal.imagem_thumb ? (
              <img
                src={sinal.imagem_thumb}
                alt={`Imagem ilustrativa do sinal ${sinal.nome}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-slate-100"
              />
            ) : (
              <div className="p-8 text-center text-slate-200 max-w-md space-y-3">
                <div className="w-16 h-16 mx-auto rounded-full bg-white/10 flex items-center justify-center font-display font-extrabold text-2xl text-[#FACC15]">
                  {sinal.letra_inicial}
                </div>
                <p className="font-display font-bold text-lg text-white">
                  Vídeo ainda não anexado para "{sinal.nome}"
                </p>
                <p className="text-sm text-slate-300">
                  Consulte os parâmetros articulatórios ao lado ou faça o upload de um arquivo MP4 no Painel Administrativo.
                </p>
              </div>
            )}
          </div>

          {/* Playback Accessibility Controls (when native video is active) */}
          {(sinal.video_arquivo || externalPlayer?.type === 'video') && (
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600">Velocidade de estudo:</span>
                {[0.5, 0.75, 1, 1.25].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => handleSpeedChange(rate)}
                    className={`px-2.5 py-1 rounded text-xs font-mono-tabular font-semibold transition-colors cursor-pointer ${
                      playbackRate === rate
                        ? 'bg-[#0056B3] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setLoopVideo((prev) => !prev)}
                aria-pressed={loopVideo}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                  loopVideo
                    ? 'bg-[#EEF4FA] border-[#0056B3]/40 text-[#004A99]'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Repetição contínua: {loopVideo ? 'Ativa' : 'Desativada'}</span>
              </button>
            </div>
          )}

          {sinal.video_url && !externalPlayer && (
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-600">Link externo cadastrado</span>
              <a
                href={sinal.video_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0056B3] hover:underline"
              >
                <span>Abrir vídeo externo</span>
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>

        {/* Sign Information & Libras Parameters */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="space-y-2 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                <span className="text-[#0056B3] font-semibold">{sinal.categoria}</span>
                <span aria-hidden="true">·</span>
                {cmImageSrc ? (
                  onFilterByCM && matchedCmKey ? (
                    <button
                      type="button"
                      onClick={() => onFilterByCM(matchedCmKey)}
                      title="Filtrar sinais por esta letra de Libras / formato de mão"
                      aria-label="Filtrar sinais por esta letra de Libras ou formato de mão"
                      className="inline-flex items-center gap-1.5 hover:text-[#003366] cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3]"
                    >
                      <span>CM:</span>
                      <img
                        src={cmImageSrc}
                        alt="Foto da letra de Libras / Configuração de Mão"
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded object-contain bg-white border border-slate-200 hover:border-[#0056B3] p-0.5 transition-colors"
                      />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <span>CM:</span>
                      <img
                        src={cmImageSrc}
                        alt="Foto da letra de Libras / Configuração de Mão"
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded object-contain bg-white border border-slate-200 p-0.5"
                      />
                    </span>
                  )
                ) : (
                  <span>
                    CM: {detectedCMs.length > 0 ? detectedCMs.join(', ') : sinal.configuracao_mao || 'Conforme vídeo'}
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono-tabular">
                  <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                  {formattedDate}
                </span>
              </div>
              <h1 className="font-display font-extrabold text-3xl text-[#003366] tracking-tight">
                {sinal.nome}
              </h1>
              <div className="flex items-center gap-2 pt-1 text-sm">
                <div className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        mediaNota != null && star <= Math.round(mediaNota)
                          ? 'fill-[#FACC15] text-[#EAB308]'
                          : 'text-slate-300'
                      }`}
                    />
                  ))}
                </div>
                {totalAvaliacoes > 0 && mediaNota != null ? (
                  <span className="font-mono-tabular font-semibold text-[#003366]">
                    {Number(mediaNota).toFixed(1)}{' '}
                    <span className="text-slate-500 font-normal">
                      ({totalAvaliacoes} {totalAvaliacoes === 1 ? 'avaliação' : 'avaliações'})
                    </span>
                  </span>
                ) : (
                  <span className="text-slate-500 text-xs">Ainda sem avaliações</span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="font-display font-bold text-sm text-slate-500">Significado e contexto</h2>
              <p className="text-base text-slate-800 leading-relaxed">{sinal.descricao}</p>
            </div>

            {/* Linguistic Parameters of Libras */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h2 className="font-display font-bold text-sm text-[#003366]">
                Parâmetros Articulatórios da Libras
              </h2>
              <dl className="space-y-3 text-sm">
                <div className="flex items-start gap-3">
                  <Hand className="w-4 h-4 text-[#0056B3] mt-0.5 shrink-0" aria-hidden="true" />
                  <div className="flex-1 space-y-2">
                    <dt className="font-semibold text-slate-900">Configuração de Mão (CM)</dt>
                    <dd className="text-slate-600">
                      {sinal.configuracao_mao || 'Conforme demonstração no vídeo do sinal.'}
                    </dd>
                    {cmImageSrc && (
                      onFilterByCM && matchedCmKey ? (
                        <button
                          type="button"
                          onClick={() => onFilterByCM(matchedCmKey)}
                          title="Filtrar sinais por esta letra de Libras / formato de mão"
                          className="inline-flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#0056B3] hover:bg-[#EEF4FA] transition-colors cursor-pointer text-left"
                        >
                          <img
                            src={cmImageSrc}
                            alt={`Foto da letra de Libras / Configuração de Mão do sinal ${sinal.nome}`}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 object-contain rounded bg-white border border-slate-200 p-0.5"
                          />
                          <span className="text-xs font-semibold text-[#003366]">
                            Filtrar por esta letra em Libras / formato
                          </span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 bg-slate-50">
                          <img
                            src={cmImageSrc}
                            alt={`Foto da letra de Libras / Configuração de Mão do sinal ${sinal.nome}`}
                            referrerPolicy="no-referrer"
                            className="w-14 h-14 object-contain rounded bg-white border border-slate-200 p-0.5"
                          />
                          <span className="text-xs font-semibold text-[#003366]">
                            Foto da letra em Libras / Configuração de Mão
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#0056B3] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="font-semibold text-slate-900">Ponto de Articulação</dt>
                    <dd className="text-slate-600">
                      {sinal.ponto_articulacao || 'Espaço neutro ou região indicada pelo intérprete.'}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Move className="w-4 h-4 text-[#0056B3] mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <dt className="font-semibold text-slate-900">Movimento</dt>
                    <dd className="text-slate-600">
                      {sinal.movimento || 'Observe a velocidade e direção na gravação acima.'}
                    </dd>
                  </div>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Nota e Avaliações Section */}
      <section aria-label="Nota e avaliações do sinal" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Rating Submission Form */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-[#003366] text-white px-5 py-3 flex items-center gap-2.5">
            <Star className="w-4 h-4 fill-[#FACC15] text-[#FACC15] shrink-0" aria-hidden="true" />
            <h2 className="font-display font-bold text-sm sm:text-base">
              Avaliar este sinal
            </h2>
          </div>

          <form onSubmit={handleSubmitReview} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-slate-700">Sua nota (1 a 5 estrelas)</span>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= (hoverNota || selectedNota);
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverNota(star)}
                      onMouseLeave={() => setHoverNota(0)}
                      onClick={() => setSelectedNota(star)}
                      aria-label={`${star} ${star === 1 ? 'estrela' : 'estrelas'}`}
                      aria-pressed={selectedNota === star}
                      className="p-1 rounded-md hover:bg-amber-50 transition-colors cursor-pointer"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          active ? 'fill-[#FACC15] text-[#EAB308]' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  );
                })}
                <span className="ml-2 text-xs font-semibold text-[#003366] font-mono-tabular">
                  {selectedNota}/5
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="review-autor" className="block text-xs font-bold text-slate-700">
                Seu nome (opcional)
              </label>
              <input
                id="review-autor"
                type="text"
                maxLength={60}
                value={autorInput}
                onChange={(e) => setAutorInput(e.target.value)}
                placeholder="Ex.: Ana Paula ou Visitante"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="review-comentario" className="block text-xs font-bold text-slate-700">
                Comentário / avaliação (opcional)
              </label>
              <textarea
                id="review-comentario"
                rows={3}
                maxLength={500}
                value={comentarioInput}
                onChange={(e) => setComentarioInput(e.target.value)}
                placeholder="O vídeo ajudou? Deixe sua opinião ou sugestão sobre este sinal..."
                className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
              />
            </div>

            {reviewFeedback && (
              <div
                role="status"
                className={`p-3 rounded-lg text-xs font-medium border ${
                  reviewFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {reviewFeedback.message}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full h-10 rounded-lg bg-[#0056B3] text-white font-display font-bold text-sm hover:bg-[#004494] disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{submittingReview ? 'Enviando...' : 'Enviar Nota e Avaliação'}</span>
            </button>
          </form>
        </div>

        {/* Submitted Evaluations List */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display font-bold text-sm sm:text-base text-[#003366] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
              <span>Avaliações Recebidas ({totalAvaliacoes})</span>
            </h2>
            {mediaNota != null && totalAvaliacoes > 0 && (
              <span className="font-mono-tabular text-xs font-bold text-[#003366]">
                Média: {Number(mediaNota).toFixed(1)} / 5.0
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {loadingReviews ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Carregando avaliações...
              </div>
            ) : avaliacoes.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 space-y-1">
                <p className="font-semibold text-slate-700">Nenhuma avaliação registrada ainda.</p>
                <p>Seja o primeiro a atribuir uma nota e comentar este sinal.</p>
              </div>
            ) : (
              avaliacoes.map((item) => {
                const reviewDate = (() => {
                  const d = new Date(item.data_avaliacao);
                  return Number.isNaN(d.getTime())
                    ? item.data_avaliacao
                    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
                })();
                return (
                  <div key={item.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-display font-bold text-sm text-[#003366]">
                          {item.autor}
                        </span>
                        <div className="flex items-center gap-0.5" aria-label={`Nota ${item.nota} de 5`}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= item.nota ? 'fill-[#FACC15] text-[#EAB308]' : 'text-slate-200'
                              }`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 font-mono-tabular">{reviewDate}</span>
                    </div>
                    {item.comentario && (
                      <p className="text-sm text-slate-700 leading-relaxed">{item.comentario}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Related Signs */}
      {relatedSigns.length > 0 && (
        <section className="space-y-4">
          <div className="bg-[#003366] text-white px-4 py-2.5 rounded-lg flex items-center justify-between">
            <h2 className="font-display font-bold text-base">
              Outros sinais relacionados ({relatedSigns.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {relatedSigns.slice(0, 5).map((rel) => (
              <SignCard
                key={rel.id}
                sinal={rel}
                cmImages={cmImages}
                onSelect={onSelectSign}
                isFavorite={favoriteIds.includes(rel.id)}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
