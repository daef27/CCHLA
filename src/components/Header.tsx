import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  siteLogo: string | null;
  showLogo: boolean;
  favoriteCount?: number;
}

export function Header({ currentView, onNavigate, siteLogo, showLogo, favoriteCount = 0 }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'inicio', label: 'Início' },
    { id: 'pesquisar', label: 'Pesquisar' },
    { id: 'favoritos', label: favoriteCount > 0 ? `Favoritos (${favoriteCount})` : 'Favoritos' },
    { id: 'sobre', label: 'Sobre' },
  ];

  const handleNav = (view: AppView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title */}
        <button
          type="button"
          onClick={() => handleNav('inicio')}
          className="flex items-center gap-4 text-left whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3]"
        >
          {showLogo && siteLogo && (
            <>
              <div className="inline-flex items-center select-none">
                <img
                  src={siteLogo}
                  alt="Símbolo em Libras do Dicionário"
                  referrerPolicy="no-referrer"
                  className="h-[60px] w-[60px] object-contain"
                />
              </div>
              <span className="hidden sm:block h-7 w-px bg-slate-200" aria-hidden="true" />
            </>
          )}
          <span className="font-display font-bold text-lg sm:text-xl text-[#003366] tracking-tight whitespace-nowrap shrink-0">
            Dicionário de Libras
          </span>
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const active = currentView === item.id || (item.id === 'inicio' && currentView === 'detalhe');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3] rounded ${
                  active ? 'text-[#0056B3] font-semibold' : 'text-slate-600 hover:text-[#003366]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#0056B3] rounded-full" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Desktop Install Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-2.5">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                  active ? 'bg-[#EEF4FA] text-[#0056B3] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <PWAInstallButton compact />
        </div>
      )}
    </header>
  );
}
