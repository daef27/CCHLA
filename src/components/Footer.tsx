interface FooterProps {
  siteLogo: string | null;
  showLogo: boolean;
  onOpenAdmin?: () => void;
}

export function Footer({ siteLogo, showLogo, onOpenAdmin }: FooterProps) {
  return (
    <footer className="mt-12 border-t border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex justify-center">
          <div className="bg-white rounded-xl px-6 py-4 flex flex-col items-center justify-center text-center min-w-[260px]">
            {showLogo && siteLogo && (
              <div className="inline-flex items-center justify-center bg-white rounded-lg p-1 select-none mb-2">
                {onOpenAdmin ? (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    aria-label="Entrar na Área Administrativa"
                    title="Entrar na Área Administrativa"
                    className="inline-flex items-center justify-center rounded-lg cursor-pointer transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056B3]"
                  >
                    <img
                      src={siteLogo}
                      alt="Símbolo em Libras do Dicionário"
                      referrerPolicy="no-referrer"
                      className="h-[75px] w-[75px] object-contain"
                    />
                  </button>
                ) : (
                  <img
                    src={siteLogo}
                    alt="Símbolo em Libras do Dicionário"
                    referrerPolicy="no-referrer"
                    className="h-[75px] w-[75px] object-contain"
                  />
                )}
              </div>
            )}
            <p className="text-[11px] text-black">
              Universidade Federal do Rio Grande do Norte
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div className="bg-[#002244] text-blue-100 py-3.5 px-4 text-center text-xs sm:text-sm flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        <span>© 2026 UFRN – Dicionário de Libras. Todos os direitos reservados.</span>
        {onOpenAdmin && (
          <>
            <span aria-hidden="true" className="text-blue-300/50">·</span>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenAdmin();
              }}
              className="text-blue-200/80 hover:text-white underline-offset-2 hover:underline text-xs"
            >
              Área Administrativa
            </a>
          </>
        )}
      </div>
    </footer>
  );
}
