import { Hand, Search, X } from 'lucide-react';
import type { FormEvent } from 'react';
import { ALPHABET, EXTRA_HANDSHAPES } from '../types';

interface AlphabetAndSearchProps {
  selectedCM: string;
  onSelectCM: (cm: string) => void;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  onSearchSubmit: () => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  categories: Array<{ categoria: string; total: number }>;
  cmCounts: Record<string, number>;
  cmImages?: Record<string, string>;
  onResetFilters: () => void;
}

export function AlphabetAndSearch({
  selectedCM,
  onSelectCM,
  searchInput,
  onSearchInputChange,
  onSearchSubmit,
  selectedCategory,
  onSelectCategory,
  categories,
  cmCounts,
  cmImages = {},
  onResetFilters,
}: AlphabetAndSearchProps) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit();
  };

  const hasActiveFilter =
    selectedCM !== '' ||
    searchInput.trim() !== '' ||
    selectedCategory !== 'Todas';

  const extraCmKeys = Array.from(
    new Set([
      ...EXTRA_HANDSHAPES,
      ...Object.keys(cmImages).filter((k) => !ALPHABET.includes(k)),
      ...Object.keys(cmCounts).filter((k) => !ALPHABET.includes(k)),
    ]),
  );

  return (
    <section aria-label="Índice A – Z de Configuração de Mão (CM) e Pesquisa" className="space-y-4">
      {/* Navy Section Header */}
      <div className="bg-[#003366] text-white px-4 py-3 rounded-lg flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Hand className="w-5 h-5 text-[#FACC15] shrink-0" aria-hidden="true" />
          <h2 className="font-display font-bold text-base sm:text-lg truncate">
            Índice Alfabético A – Z de Configuração de Mão (CM)
          </h2>
        </div>

        {hasActiveFilter && (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-medium text-blue-100 hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* A-Z + Standard Handshapes Grid (Configuração de Mão - CM) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por Configuração de Mão (CM)">
          <button
            type="button"
            onClick={() => onSelectCM('')}
            aria-pressed={selectedCM === ''}
            className={`h-11 px-3.5 rounded-lg font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3] ${
              selectedCM === ''
                ? 'bg-[#0056B3] text-white shadow-sm'
                : 'bg-white text-[#003366] border border-slate-200 hover:bg-[#EEF4FA]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Todas as CMs</span>
          </button>

          {ALPHABET.map((cm) => {
            const count = cmCounts[cm] || 0;
            const active = selectedCM === cm;
            const cmImg = cmImages[cm];
            return (
              <button
                key={cm}
                type="button"
                onClick={() => onSelectCM(cm)}
                aria-pressed={active}
                aria-label={
                  count > 0
                    ? `Configuração de Mão ${cm} em Libras (${count} ${count === 1 ? 'sinal' : 'sinais'})`
                    : `Configuração de Mão ${cm} em Libras`
                }
                title={
                  count > 0
                    ? `Configuração de Mão ${cm} em Libras (${count} ${count === 1 ? 'sinal' : 'sinais'})`
                    : `Configuração de Mão ${cm} em Libras`
                }
                className={`min-w-[46px] h-11 px-2 rounded-lg font-display font-bold text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3] ${
                  active
                    ? 'bg-[#0056B3] text-white shadow-sm'
                    : count > 0 || cmImg
                      ? 'bg-white text-[#003366] border border-slate-200 hover:bg-[#EEF4FA]'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-200/70'
                }`}
              >
                {cmImg ? (
                  <img
                    src={cmImg}
                    alt={`Configuração de Mão em Libras ${cm}`}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded object-contain bg-white shrink-0"
                  />
                ) : (
                  <span>{cm}</span>
                )}
              </button>
            );
          })}

          {extraCmKeys.map((cm) => {
            const count = cmCounts[cm] || 0;
            const active = selectedCM === cm;
            const cmImg = cmImages[cm];
            return (
              <button
                key={cm}
                type="button"
                onClick={() => onSelectCM(cm)}
                aria-pressed={active}
                aria-label={
                  count > 0
                    ? `Forma de mão ${cm} em Libras (${count} ${count === 1 ? 'sinal' : 'sinais'})`
                    : `Forma de mão ${cm} em Libras`
                }
                title={
                  count > 0
                    ? `CM ${cm} (${count} ${count === 1 ? 'sinal' : 'sinais'})`
                    : `CM ${cm}`
                }
                className={`h-11 ${cmImg ? 'min-w-[46px] px-2' : 'px-3'} rounded-lg font-display font-bold text-xs sm:text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3] ${
                  active
                    ? 'bg-[#0056B3] text-white shadow-sm'
                    : count > 0 || cmImg
                      ? 'bg-white text-[#003366] border border-slate-200 hover:bg-[#EEF4FA]'
                      : 'bg-slate-100 text-slate-400 border border-slate-200 hover:bg-slate-200/70'
                }`}
              >
                {cmImg ? (
                  <img
                    src={cmImg}
                    alt={`Forma de mão em Libras: ${cm}`}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded object-contain bg-white shrink-0"
                  />
                ) : (
                  <span>{cm}</span>
                )}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-600 flex items-center gap-1.5">
          <Hand className="w-3.5 h-3.5 text-[#0056B3] shrink-0" aria-hidden="true" />
          <span>
            {selectedCM
              ? `Filtrando sinais pela Configuração de Mão (CM): ${selectedCM}`
              : 'Selecione uma Configuração de Mão (CM) de A–Z ou formato de mão para filtrar os sinais em Libras.'}
          </span>
        </p>
      </div>

      {/* Search Bar & Category Filter */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => onSearchInputChange(e.target.value)}
            placeholder="Pesquisar sinal pelo nome, significado ou configuração de mão..."
            aria-label="Pesquisar sinal pelo nome ou configuração de mão"
            className="w-full h-11 pl-11 pr-10 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3] focus:border-[#0056B3]"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => onSearchInputChange('')}
              aria-label="Limpar pesquisa"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => onSelectCategory(e.target.value)}
          aria-label="Filtrar por categoria"
          className="h-11 px-3.5 rounded-lg bg-white border border-slate-300 text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
        >
          <option value="Todas">Todas as categorias</option>
          {categories.map((cat) => (
            <option key={cat.categoria} value={cat.categoria}>
              {cat.categoria} ({cat.total})
            </option>
          ))}
        </select>

        <button
          type="submit"
          className="h-11 px-6 rounded-lg bg-[#0056B3] text-white font-display font-bold text-sm hover:bg-[#004494] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0056B3]"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>Buscar</span>
        </button>
      </form>
    </section>
  );
}

