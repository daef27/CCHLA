export interface Sinal {
  id: number;
  nome: string;
  letra_inicial: string;
  descricao: string;
  categoria: string;
  video_arquivo: string | null;
  video_url: string | null;
  imagem_thumb: string | null;
  imagem_cm?: string | null;
  configuracao_mao: string | null;
  ponto_articulacao: string | null;
  movimento: string | null;
  data_cadastro: string;
  media_nota?: number | null;
  total_avaliacoes?: number;
}

export interface Avaliacao {
  id: number;
  sinal_id: number;
  sinal_nome?: string;
  autor: string;
  nota: number;
  comentario: string | null;
  data_avaliacao: string;
}

export interface VisitaItem {
  id: number;
  visitor_id: string;
  estado: string;
  cidade: string | null;
  pais: string;
  dispositivo: string;
  navegador: string;
  sistema: string;
  idioma: string;
  fuso_horario: string | null;
  modo_acesso: string;
  data_acesso: string;
}

export interface PessoaResumo {
  visitor_id: string;
  total_entradas: number;
  ultimo_acesso: string;
  primeiro_acesso: string;
  estado: string;
  cidade: string | null;
  dispositivo: string;
  navegador: string;
  sistema: string;
  idioma: string;
  modo_acesso: string;
}

export interface VisitasResumo {
  total_acessos: number;
  pessoas_unicas: number;
  acessos_hoje: number;
  acessos_rn: number;
  pessoas_rn: number;
  acessos_app: number;
  por_estado: Array<{ estado: string; acessos: number; pessoas: number }>;
  por_dispositivo: Array<{ dispositivo: string; acessos: number }>;
  pessoas: PessoaResumo[];
  recentes: VisitaItem[];
}

export interface DictionaryStats {
  total: number;
  letterCounts: Record<string, number>;
  cmCounts?: Record<string, number>;
  cmImages?: Record<string, string>;
  categories: Array<{ categoria: string; total: number }>;
}

export interface BannerConfig {
  presenter_video: string | null;
  presenter_video_url: string | null;
  show_presenter: boolean;
  show_emblem: boolean;
  emblem_title: string;
  emblem_subtitle: string;
  site_logo: string | null;
  show_logo: boolean;
}

export type AppView = 'inicio' | 'pesquisar' | 'favoritos' | 'sobre' | 'detalhe' | 'admin';

export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export const EXTRA_HANDSHAPES = ['Aberta', 'Garra', 'Pinça', 'Dedo Médio'];

export const DEFAULT_CATEGORIES = [
  'Emoções',
  'Alimentação',
  'Lar',
  'Educação',
  'Família',
  'Universidade',
  'Inclusão',
  'Cumprimentos',
  'Tecnologia',
  'Saúde',
  'Sociedade',
  'Geografia',
];

export function extractConfiguracoesMao(configuracaoMao: string | null | undefined): string[] {
  if (!configuracaoMao) return [];
  const raw = configuracaoMao.trim();
  if (!raw) return [];

  const found = new Set<string>();

  const directMatch = raw.match(/^(?:CM[\s:-]*)?([A-Z])$/);
  if (directMatch) {
    found.add(directMatch[1]);
  }

  const contextRegex = /(?:[Ee]m|[Cc]onfigura[çc][ãa]o(?:\s+em)?|[Ll]etra|CM)\s+([A-Z])(?![a-zA-ZÀ-ÿ])/g;
  for (const match of raw.matchAll(contextRegex)) {
    found.add(match[1]);
  }

  const spellRegex = /\b([A-Z](?:-[A-Z])+)\b/g;
  for (const match of raw.matchAll(spellRegex)) {
    for (const part of match[1].split('-')) {
      if (/^[A-Z]$/.test(part)) found.add(part);
    }
  }

  if (/m[ãa]os?\s+(?:planas?|abertas?)|configura[çc][ãa]o\s+5|\bem\s+5\b/i.test(raw)) {
    found.add('Aberta');
  } else if (found.size === 0 && /palma\s+aberta/i.test(raw)) {
    found.add('Aberta');
  }

  if (/\bgarra\b/i.test(raw)) {
    found.add('Garra');
  }

  if (/\bpin[çc]a\b/i.test(raw)) {
    found.add('Pinça');
  }

  if (/\bdedo\s+m[ée]dio\b/i.test(raw)) {
    found.add('Dedo Médio');
  }

  return Array.from(found);
}
