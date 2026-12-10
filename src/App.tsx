/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Play, Star } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AboutView } from './components/AboutView';
import { AdminPanel } from './components/AdminPanel';
import { AlphabetAndSearch } from './components/AlphabetAndSearch';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SignCard } from './components/SignCard';
import { SignDetailView } from './components/SignDetailView';
import type { AppView, BannerConfig, DictionaryStats, Sinal } from './types';

const DEFAULT_BANNER: BannerConfig = {
  presenter_video: '/media/videos/amor.mp4',
  presenter_video_url: null,
  show_presenter: true,
  show_emblem: true,
  emblem_title: 'LIBRAS',
  emblem_subtitle: 'Uma língua, uma ponte para inclusão.',
  site_logo: '/favicon.ico',
  show_logo: true,
};

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return (
    pathname === '/admin' ||
    params.get('admin') === '1' ||
    window.location.hash === '#admin' ||
    window.location.hash === '#/admin'
  );
}

export default function App() {
  const [view, setView] = useState<AppView>(() => (isAdminLocation() ? 'admin' : 'inicio'));
  const [selectedCM, setSelectedCM] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');

  const [sinais, setSinais] = useState<Sinal[]>([]);
  const [stats, setStats] = useState<DictionaryStats>({
    total: 0,
    letterCounts: {},
    cmCounts: {},
    cmImages: {},
    categories: [],
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [activeSign, setActiveSign] = useState<Sinal | null>(null);
  const [relatedSigns, setRelatedSigns] = useState<Sinal[]>([]);
  const [adminToken, setAdminTokenState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage.getItem('cchla-admin-token');
  });
  const setAdminToken = (token: string | null) => {
    if (token) {
      window.sessionStorage.setItem('cchla-admin-token', token);
    } else {
      window.sessionStorage.removeItem('cchla-admin-token');
    }
    setAdminTokenState(token);
  };
  const [pendingEditSign, setPendingEditSign] = useState<Sinal | null>(null);
  const [initialAdminTab, setInitialAdminTab] = useState<'sinais' | 'cm'>(() => {
    if (typeof window !== 'undefined') {
      const tab = new URLSearchParams(window.location.search).get('tab');
      if (tab === 'cm') return 'cm';
    }
    return 'sinais';
  });
  const [banner, setBanner] = useState<BannerConfig>(DEFAULT_BANNER);
  const [favoriteIds, setFavoriteIds] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('ufrn_libras_favoritos');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((id): id is number => typeof id === 'number' && Number.isInteger(id))
        : [];
    } catch {
      return [];
    }
  });

  const catalogSectionRef = useRef<HTMLDivElement | null>(null);

  const handleToggleFavorite = useCallback((id: number) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem('ufrn_libras_favoritos', JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const loadBanner = useCallback(async () => {
    try {
      const res = await fetch('/api/banner');
      if (!res.ok) return;
      const data = (await res.json()) as { banner: BannerConfig };
      if (data.banner) setBanner(data.banner);
    } catch {
      // Keep default banner on transient error
    }
  }, []);

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch('/api/stats');
      if (!res.ok) return;
      const data = (await res.json()) as DictionaryStats;
      setStats(data);
    } catch {
      // Stats will retry on next action
    }
  }, []);

  const loadSigns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (view !== 'favoritos') {
        if (selectedCM) params.set('cm', selectedCM);
        if (appliedSearch) params.set('q', appliedSearch);
        if (selectedCategory && selectedCategory !== 'Todas') {
          params.set('categoria', selectedCategory);
        }
      }

      const query = params.toString();
      const res = await fetch(query ? `/api/sinais?${query}` : '/api/sinais');
      if (!res.ok) {
        throw new Error('Falha ao consultar os sinais.');
      }
      const data = (await res.json()) as { sinais: Sinal[] };
      setSinais(data.sinais || []);
    } catch {
      setError('Não foi possível carregar os sinais do banco de dados. Acesse o painel de cadastro para gerenciar os sinais.');
    } finally {
      setLoading(false);
    }
  }, [view, selectedCM, appliedSearch, selectedCategory]);

  useEffect(() => {
    void loadStats();
    void loadBanner();
  }, [loadStats, loadBanner]);

  useEffect(() => {
    const iconHref = banner.show_logo && banner.site_logo ? banner.site_logo : '/favicon.ico';
    const iconLink = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (iconLink) {
      iconLink.href = iconHref;
    }
  }, [banner.site_logo, banner.show_logo]);

  useEffect(() => {
    void loadSigns();
  }, [loadSigns]);

  useEffect(() => {
    if (view === 'admin') return;
    try {
      if (window.sessionStorage.getItem('ufrn_libras_visit_logged')) return;
      window.sessionStorage.setItem('ufrn_libras_visit_logged', '1');

      let visitorId = window.localStorage.getItem('ufrn_libras_visitor_id') || '';
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
        visitorId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem('ufrn_libras_visitor_id', visitorId);
      }

      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      const idioma = navigator.language || 'pt-BR';
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;

      void fetch('/api/visitas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitor_id: visitorId,
          timezone,
          idioma,
          modo_acesso: isStandalone ? 'App (PWA)' : 'Site Web',
        }),
      });
    } catch {
      // Ignore storage or tracking errors
    }
  }, [view]);

  useEffect(() => {
    const handlePopState = () => {
      setView((prev) => {
        if (isAdminLocation()) return 'admin';
        return prev === 'admin' ? 'inicio' : prev;
      });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleOpenSign = async (sinal: Sinal) => {
    setActiveSign(sinal);
    setView('detalhe');
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const res = await fetch(`/api/sinais?letra=${encodeURIComponent(sinal.letra_inicial)}`);
      const data = (await res.json()) as { sinais: Sinal[] };
      const others = (data.sinais || []).filter((item) => item.id !== sinal.id);
      setRelatedSigns(others);
    } catch {
      setRelatedSigns([]);
    }
  };

  const handleNavigate = (nextView: AppView) => {
    setView(nextView);
    const targetPath = nextView === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath || window.location.search || window.location.hash) {
      window.history.pushState(null, '', targetPath);
    }
    if (nextView === 'pesquisar') {
      setTimeout(() => {
        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSelectCM = (cm: string) => {
    setSelectedCM(cm);
    if (view !== 'inicio' && view !== 'pesquisar') {
      setView('inicio');
    }
  };

  const handleResetFilters = () => {
    setSelectedCM('');
    setSearchInput('');
    setAppliedSearch('');
    setSelectedCategory('Todas');
  };

  const handleDataChanged = () => {
    void loadStats();
    void loadSigns();
    void loadBanner();
    if (activeSign) {
      void fetch(`/api/sinais/${activeSign.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { sinal?: Sinal } | null) => {
          if (data?.sinal) setActiveSign(data.sinal);
        })
        .catch(() => {});
    }
  };

  const resultsHeading = (() => {
    const parts: string[] = [];
    if (selectedCM) parts.push(`CM: ${selectedCM}`);
    if (appliedSearch) parts.push(`Busca: "${appliedSearch}"`);
    if (selectedCategory !== 'Todas') parts.push(`Categoria: ${selectedCategory}`);
    return parts.length > 0
      ? `Sinais Encontrados – ${parts.join(' · ')}`
      : 'Sinais Encontrados – Acervo Geral';
  })();

  const favoriteSigns = useMemo(
    () => sinais.filter((s) => favoriteIds.includes(s.id)),
    [sinais, favoriteIds],
  );

  if (view === 'admin') {
    return (
      <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
        <main className="flex-1">
          <AdminPanel
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
            initialEditSign={pendingEditSign}
            onClearInitialEdit={() => setPendingEditSign(null)}
            initialTab={initialAdminTab}
            onViewSign={handleOpenSign}
            onDataChanged={handleDataChanged}
            onBackToSite={() => {
              setInitialAdminTab('sinais');
              handleNavigate('inicio');
            }}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      <Header
        currentView={view}
        onNavigate={handleNavigate}
        siteLogo={banner.site_logo}
        showLogo={banner.show_logo}
        favoriteCount={favoriteIds.length}
      />

      <main className="flex-1">
        {(view === 'inicio' || view === 'pesquisar') && (
          <>
            {view === 'inicio' && (
              <HeroBanner
                totalSigns={stats.total}
                banner={banner}
                onExploreClick={() =>
                  catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
              />
            )}

            <div
              ref={catalogSectionRef}
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-7"
            >
              <AlphabetAndSearch
                selectedCM={selectedCM}
                onSelectCM={handleSelectCM}
                searchInput={searchInput}
                onSearchInputChange={(val) => {
                  setSearchInput(val);
                  if (val === '') setAppliedSearch('');
                }}
                onSearchSubmit={() => setAppliedSearch(searchInput.trim())}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                categories={stats.categories}
                cmCounts={stats.cmCounts || {}}
                cmImages={stats.cmImages || {}}
                onResetFilters={handleResetFilters}
              />

              {/* Results Section */}
              <section aria-label="Resultados dos sinais" className="space-y-4">
                <div className="bg-[#003366] text-white px-4 py-3 rounded-lg flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Play className="w-4 h-4 fill-current text-[#FACC15] shrink-0" aria-hidden="true" />
                    <h2 className="font-display font-bold text-base sm:text-lg truncate">
                      {resultsHeading}
                    </h2>
                  </div>
                  <span className="font-mono-tabular text-xs sm:text-sm text-blue-100 whitespace-nowrap shrink-0">
                    {sinais.length} {sinais.length === 1 ? 'sinal' : 'sinais'}
                  </span>
                </div>

                {error ? (
                  <div className="bg-white rounded-xl border border-red-200 p-8 text-center space-y-4">
                    <p className="text-red-700 text-sm font-medium">{error}</p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void loadSigns()}
                        className="px-4 py-2 rounded-lg bg-[#0056B3] text-white text-sm font-semibold hover:bg-[#004494] cursor-pointer"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  </div>
                ) : loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                    {[1, 2, 3, 4, 5].map((skeleton) => (
                      <div
                        key={skeleton}
                        className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse"
                      />
                    ))}
                  </div>
                ) : sinais.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
                    <p className="font-display font-bold text-lg text-[#003366]">
                      Nenhum sinal encontrado para os filtros selecionados
                    </p>
                    <p className="text-sm text-slate-600 max-w-md mx-auto">
                      Tente escolher outra letra no índice A–Z, outra Configuração de Mão (CM) ou limpar o termo de pesquisa para visualizar os sinais cadastrados.
                    </p>
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="px-4 py-2 rounded-lg bg-[#0056B3] text-white text-sm font-semibold hover:bg-[#004494] cursor-pointer"
                      >
                        Mostrar todos os sinais
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                    {sinais.map((sinal) => (
                      <SignCard
                        key={sinal.id}
                        sinal={sinal}
                        cmImages={stats.cmImages || {}}
                        onSelect={handleOpenSign}
                        isFavorite={favoriteIds.includes(sinal.id)}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {view === 'favoritos' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <div className="bg-[#003366] text-white px-5 py-4 rounded-xl flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Star className="w-5 h-5 fill-[#FACC15] text-[#FACC15] shrink-0" aria-hidden="true" />
                <h1 className="font-display font-bold text-lg sm:text-xl">
                  Sinais Favoritos
                </h1>
              </div>
              <span className="font-mono-tabular text-xs sm:text-sm text-blue-100 whitespace-nowrap">
                {favoriteSigns.length} {favoriteSigns.length === 1 ? 'sinal' : 'sinais'}
              </span>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {[1, 2, 3, 4, 5].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse"
                  />
                ))}
              </div>
            ) : favoriteSigns.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
                <Star className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="font-display font-bold text-lg text-[#003366]">
                  Nenhum sinal favoritado ainda
                </p>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Clique no ícone de estrela em qualquer sinal do dicionário para salvá-lo aqui para estudo rápido.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleNavigate('inicio')}
                    className="px-4 py-2 rounded-lg bg-[#0056B3] text-white text-sm font-semibold hover:bg-[#004494] cursor-pointer"
                  >
                    Explorar sinais
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {favoriteSigns.map((sinal) => (
                  <SignCard
                    key={sinal.id}
                    sinal={sinal}
                    cmImages={stats.cmImages || {}}
                    onSelect={handleOpenSign}
                    isFavorite
                    onToggleFavorite={handleToggleFavorite}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'detalhe' && activeSign && (
          <SignDetailView
            sinal={activeSign}
            relatedSigns={relatedSigns}
            cmImages={stats.cmImages || {}}
            onBack={() => setView('inicio')}
            onSelectSign={handleOpenSign}
            onFilterByCM={(cm) => {
              setSelectedCM(cm);
              setView('inicio');
              setTimeout(() => {
                catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 60);
            }}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onReviewSubmitted={() => void loadSigns()}
          />
        )}

        {view === 'sobre' && <AboutView onGoToDictionary={() => handleNavigate('inicio')} />}
      </main>

      <Footer
        siteLogo={banner.site_logo}
        showLogo={banner.show_logo}
        onOpenAdmin={() => handleNavigate('admin')}
      />
      <OfflineIndicator />
    </div>
  );
}
