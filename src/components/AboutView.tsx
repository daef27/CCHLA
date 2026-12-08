import { BookOpen, GraduationCap, Hand, ShieldCheck, Video } from 'lucide-react';

interface AboutViewProps {
  onGoToDictionary: () => void;
}

export function AboutView({ onGoToDictionary }: AboutViewProps) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <section className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#0056B3]">Sobre o Projeto Institucional</p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#003366] text-balance">
            Dicionário Digital de Libras — Universidade Federal do Rio Grande do Norte
          </h1>
        </div>
        <p className="text-base text-slate-700 leading-relaxed">
          O Dicionário de Libras da UFRN promove o acesso aberto à Língua Brasileira de Sinais para estudantes, docentes, servidores técnico-administrativos e toda a comunidade externa. Reconhecida oficialmente pela Lei nº 10.436/2002 e regulamentada pelo Decreto nº 5.626/2005, a Libras é um meio legal de comunicação e expressão de estrutura gramatical própria.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onGoToDictionary}
            className="px-5 py-2.5 rounded-lg bg-[#0056B3] text-white font-display font-bold text-sm hover:bg-[#004494] transition-colors cursor-pointer"
          >
            Explorar o acervo de sinais
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FA] text-[#0056B3] flex items-center justify-center">
            <Hand className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display font-bold text-lg text-[#003366]">
            Estrutura Gramatical e Parâmetros
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Cada verbete apresenta configuração de mão, ponto de articulação e movimento, facilitando a aprendizagem correta tanto de vocabulário cotidiano quanto de termos acadêmicos da UFRN.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FA] text-[#0056B3] flex items-center justify-center">
            <Video className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display font-bold text-lg text-[#003366]">
            Vídeos MP4 com Controle de Velocidade
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Os sinais contam com reprodução direta em MP4 ou links externos, permitindo reduzir a velocidade para 0,5x e ativar repetição contínua para acompanhar cada detalhe gestual.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FA] text-[#0056B3] flex items-center justify-center">
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display font-bold text-lg text-[#003366]">
            Índice Alfabético A–Z e Categorias
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            A busca normaliza automaticamente acentos gráficos da língua portuguesa (como ÁGUA na letra A) e combina filtros por letra inicial, palavra-chave e categoria temática.
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-3">
          <div className="w-10 h-10 rounded-lg bg-[#EEF4FA] text-[#0056B3] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display font-bold text-lg text-[#003366]">
            Gestão Administrativa em SQLite
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Tradutores, professores e pesquisadores autorizados podem cadastrar novos sinais, enviar gravações MP4 e atualizar descrições diretamente pelo Painel Administrativo sem alterar código.
          </p>
        </div>
      </section>

      <section className="bg-[#EEF4FA] border border-[#0056B3]/15 rounded-xl p-6 flex items-center gap-4">
        <GraduationCap className="w-8 h-8 text-[#004A99] shrink-0" aria-hidden="true" />
        <p className="text-sm text-slate-700">
          Compromisso permanente com a acessibilidade comunicacional no ensino superior público brasileiro.
        </p>
      </section>
    </div>
  );
}
