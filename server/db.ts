import { DatabaseSync } from 'node:sqlite';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface SinalRecord {
  id: number;
  nome: string;
  letra_inicial: string;
  descricao: string;
  categoria: string;
  video_arquivo: string | null;
  video_url: string | null;
  imagem_thumb: string | null;
  imagem_cm: string | null;
  configuracao_mao: string | null;
  ponto_articulacao: string | null;
  movimento: string | null;
  data_cadastro: string;
  media_nota?: number | null;
  total_avaliacoes?: number;
}

export interface AvaliacaoRecord {
  id: number;
  sinal_id: number;
  sinal_nome?: string;
  autor: string;
  nota: number;
  comentario: string | null;
  data_avaliacao: string;
}

export interface VisitaRecord {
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

export interface BannerConfigRecord {
  id: number;
  presenter_image: string | null;
  presenter_video: string | null;
  presenter_video_url: string | null;
  show_presenter: number;
  show_emblem: number;
  emblem_title: string;
  emblem_subtitle: string;
  site_logo: string | null;
  show_logo: number;
}

const APP_DATA_DIR = path.resolve(process.env.APP_DATA_DIR || process.cwd());
export const DB_PATH = path.join(APP_DATA_DIR, 'db.sqlite3');
export const MEDIA_VIDEOS_DIR = path.join(APP_DATA_DIR, 'media', 'videos');
export const MEDIA_IMAGES_DIR = path.join(APP_DATA_DIR, 'media', 'images');

fs.mkdirSync(APP_DATA_DIR, { recursive: true });
fs.mkdirSync(MEDIA_VIDEOS_DIR, { recursive: true });
fs.mkdirSync(MEDIA_IMAGES_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS sinais (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    letra_inicial TEXT NOT NULL,
    descricao TEXT NOT NULL,
    categoria TEXT NOT NULL,
    video_arquivo TEXT,
    video_url TEXT,
    imagem_thumb TEXT,
    configuracao_mao TEXT,
    ponto_articulacao TEXT,
    movimento TEXT,
    data_cadastro TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_sinais_letra ON sinais(letra_inicial);
  CREATE INDEX IF NOT EXISTS idx_sinais_nome ON sinais(nome);

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS banner_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    presenter_image TEXT,
    presenter_video TEXT,
    presenter_video_url TEXT,
    show_presenter INTEGER NOT NULL DEFAULT 1,
    show_emblem INTEGER NOT NULL DEFAULT 1,
    emblem_title TEXT NOT NULL DEFAULT 'LIBRAS',
    emblem_subtitle TEXT NOT NULL DEFAULT 'Uma língua, uma ponte para inclusão.',
    site_logo TEXT,
    show_logo INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS avaliacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sinal_id INTEGER NOT NULL,
    autor TEXT NOT NULL DEFAULT 'Visitante',
    nota INTEGER NOT NULL CHECK (nota >= 1 AND nota <= 5),
    comentario TEXT,
    data_avaliacao TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (sinal_id) REFERENCES sinais(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_avaliacoes_sinal_id ON avaliacoes(sinal_id);

  CREATE TABLE IF NOT EXISTS visitas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id TEXT NOT NULL,
    estado TEXT NOT NULL DEFAULT 'Não identificado',
    cidade TEXT,
    pais TEXT NOT NULL DEFAULT 'BR',
    dispositivo TEXT NOT NULL DEFAULT 'Computador',
    navegador TEXT NOT NULL DEFAULT 'Navegador',
    sistema TEXT NOT NULL DEFAULT 'Sistema',
    idioma TEXT NOT NULL DEFAULT 'pt-BR',
    fuso_horario TEXT,
    modo_acesso TEXT NOT NULL DEFAULT 'Site Web',
    data_acesso TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cm_imagens (
    cm_key TEXT PRIMARY KEY,
    imagem_path TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_visitas_data ON visitas(data_acesso);
  CREATE INDEX IF NOT EXISTS idx_visitas_estado ON visitas(estado);
  CREATE INDEX IF NOT EXISTS idx_visitas_visitor ON visitas(visitor_id);
`);

export function ensureSinaisColumns(): void {
  const columns = db.prepare('PRAGMA table_info(sinais)').all() as Array<{ name: string }>;
  const existing = new Set(columns.map((c) => c.name));
  if (!existing.has('imagem_cm')) {
    db.exec('ALTER TABLE sinais ADD COLUMN imagem_cm TEXT');
  }
}

export function ensureAdminConfigColumns(): void {
  const columns = db.prepare('PRAGMA table_info(admin_config)').all() as Array<{ name: string }>;
  if (!columns.some((column) => column.name === 'username')) {
    db.exec("ALTER TABLE admin_config ADD COLUMN username TEXT NOT NULL DEFAULT 'admin'");
  }
}

export function ensureVisitasColumns(): void {
  const columns = db.prepare('PRAGMA table_info(visitas)').all() as Array<{ name: string }>;
  const existing = new Set(columns.map((c) => c.name));
  if (!existing.has('navegador')) {
    db.exec("ALTER TABLE visitas ADD COLUMN navegador TEXT NOT NULL DEFAULT 'Navegador'");
  }
  if (!existing.has('sistema')) {
    db.exec("ALTER TABLE visitas ADD COLUMN sistema TEXT NOT NULL DEFAULT 'Sistema'");
  }
  if (!existing.has('idioma')) {
    db.exec("ALTER TABLE visitas ADD COLUMN idioma TEXT NOT NULL DEFAULT 'pt-BR'");
  }
  if (!existing.has('fuso_horario')) {
    db.exec('ALTER TABLE visitas ADD COLUMN fuso_horario TEXT');
  }
}

export const DEFAULT_PRESENTER_IMAGE = '/src/assets/images/hero_libras_presenter_1796438831052.jpg';
export const DEFAULT_BANNER_VIDEO = '/media/videos/amor.mp4';
export const DEFAULT_SITE_LOGO = '/assets/aistudio/Imagem_ChatGPT_5_12_2026__15_07_44_e6952bff.webp';

export function ensureBannerConfig(): BannerConfigRecord {
  const columns = db.prepare('PRAGMA table_info(banner_config)').all() as Array<{ name: string }>;
  const hasPresenterVideo = columns.some((c) => c.name === 'presenter_video');
  const hasPresenterVideoUrl = columns.some((c) => c.name === 'presenter_video_url');
  const hasSiteLogo = columns.some((c) => c.name === 'site_logo');
  const hasShowLogo = columns.some((c) => c.name === 'show_logo');

  if (!hasPresenterVideo) {
    db.exec('ALTER TABLE banner_config ADD COLUMN presenter_video TEXT');
  }
  if (!hasPresenterVideoUrl) {
    db.exec('ALTER TABLE banner_config ADD COLUMN presenter_video_url TEXT');
  }
  if (!hasSiteLogo) {
    db.exec('ALTER TABLE banner_config ADD COLUMN site_logo TEXT');
  }
  if (!hasShowLogo) {
    db.exec('ALTER TABLE banner_config ADD COLUMN show_logo INTEGER NOT NULL DEFAULT 1');
  }
  if (!hasPresenterVideo) {
    // Migrate existing row away from static presenter image to video
    db.prepare(
      'UPDATE banner_config SET presenter_image = NULL, presenter_video = ?, show_presenter = 1 WHERE id = 1',
    ).run(DEFAULT_BANNER_VIDEO);
  }
  if (!hasSiteLogo) {
    db.prepare(
      'UPDATE banner_config SET site_logo = ?, show_logo = 1 WHERE id = 1',
    ).run(DEFAULT_SITE_LOGO);
  }

  const existing = db.prepare('SELECT * FROM banner_config WHERE id = 1').get() as
    | BannerConfigRecord
    | undefined;
  if (existing) return existing;

  db.prepare(
    `INSERT INTO banner_config (id, presenter_image, presenter_video, presenter_video_url, show_presenter, show_emblem, emblem_title, emblem_subtitle, site_logo, show_logo)
     VALUES (1, NULL, ?, NULL, 1, 1, 'LIBRAS', 'Uma língua, uma ponte para inclusão.', ?, 1)`,
  ).run(DEFAULT_BANNER_VIDEO, DEFAULT_SITE_LOGO);

  return db.prepare('SELECT * FROM banner_config WHERE id = 1').get() as unknown as BannerConfigRecord;
}

export function extrairLetraInicial(nome: string): string {
  const clean = nome
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const match = clean.match(/[A-Z]/);
  return match ? match[0] : 'A';
}

export function extractConfiguracoesMao(configuracaoMao: string | null | undefined): string[] {
  if (!configuracaoMao) return [];
  const raw = configuracaoMao.trim();
  if (!raw) return [];

  const found = new Set<string>();

  // 1. Direct single letter ("L") or explicit CM prefix ("CM L", "CM-A")
  const directMatch = raw.match(/^(?:CM[\s:-]*)?([A-Z])$/);
  if (directMatch) {
    found.add(directMatch[1]);
  }

  // 2. Contextual Libras CM phrases (case-sensitive on the [A-Z] capture to avoid Portuguese articles)
  const contextRegex = /(?:[Ee]m|[Cc]onfigura[çc][ãa]o(?:\s+em)?|[Ll]etra|CM)\s+([A-Z])(?![a-zA-ZÀ-ÿ])/g;
  for (const match of raw.matchAll(contextRegex)) {
    found.add(match[1]);
  }

  // 3. Hyphenated fingerspelling (e.g. "U-F-R-N")
  const spellRegex = /\b([A-Z](?:-[A-Z])+)\b/g;
  for (const match of raw.matchAll(spellRegex)) {
    for (const part of match[1].split('-')) {
      if (/^[A-Z]$/.test(part)) found.add(part);
    }
  }

  // 4. Named foundational Libras handshapes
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

interface SeedVideoSpec {
  sourceImage: string;
  outputVideo: string;
}

const DEMO_VIDEOS_TO_BUILD: SeedVideoSpec[] = [
  {
    sourceImage: 'src/assets/images/sign_amor_1796438831910.jpg',
    outputVideo: 'amor.mp4',
  },
  {
    sourceImage: 'src/assets/images/sign_agua_1796438831849.jpg',
    outputVideo: 'agua.mp4',
  },
  {
    sourceImage: 'src/assets/images/sign_casa_1796438831567.jpg',
    outputVideo: 'casa.mp4',
  },
  {
    sourceImage: 'src/assets/images/sign_escola_1796438832703.jpg',
    outputVideo: 'escola.mp4',
  },
  {
    sourceImage: 'src/assets/images/sign_familia_1796438833240.jpg',
    outputVideo: 'familia.mp4',
  },
];

export function ensureDemoVideos(): void {
  for (const spec of DEMO_VIDEOS_TO_BUILD) {
    const srcPath = path.resolve(process.cwd(), spec.sourceImage);
    const outPath = path.resolve(MEDIA_VIDEOS_DIR, spec.outputVideo);
    if (!outPath.startsWith(MEDIA_VIDEOS_DIR + path.sep)) continue;
    if (fs.existsSync(outPath) || !fs.existsSync(srcPath)) continue;

    execFile(
      'ffmpeg',
      [
        '-y',
        '-loop',
        '1',
        '-i',
        srcPath,
        '-t',
        '3',
        '-vf',
        'scale=720:540:force_original_aspect_ratio=decrease,pad=720:540:(ow-iw)/2:(oh-ih)/2,zoompan=z=\'min(zoom+0.0012,1.08)\':d=75:x=\'iw/2-(iw/zoom/2)\':y=\'ih/2-(ih/zoom/2)\':s=720x540',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        '-an',
        outPath,
      ],
      { timeout: 15000 },
      (err) => {
        if (err) {
          console.warn(`Aviso ao gerar vídeo de demonstração ${spec.outputVideo}:`, err.message);
        }
      },
    );
  }
}

export function seedDatabaseIfEmpty(): void {
  const seededFlag = db
    .prepare("SELECT value FROM app_meta WHERE key = 'initial_seed_done'")
    .get() as { value: string } | undefined;
  if (seededFlag?.value === '1') {
    return;
  }

  const countRow = db.prepare('SELECT COUNT(*) AS total FROM sinais').get() as { total: number };
  if (countRow.total > 0) {
    db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seed_done', '1')").run();
    return;
  }

  const initialSigns: Array<{
    nome: string;
    descricao: string;
    categoria: string;
    video_arquivo: string | null;
    video_url: string | null;
    imagem_thumb: string | null;
    configuracao_mao: string;
    ponto_articulacao: string;
    movimento: string;
  }> = [
    {
      nome: 'AMOR',
      descricao: 'Expressa carinho, afeto e sentimento profundo.',
      categoria: 'Emoções',
      video_arquivo: '/media/videos/amor.mp4',
      video_url: null,
      imagem_thumb: '/src/assets/images/sign_amor_1796438831910.jpg',
      configuracao_mao: 'Mãos abertas com dedos unidos',
      ponto_articulacao: 'Tórax (região do coração)',
      movimento: 'Mãos cruzadas pressionando suavemente o peito',
    },
    {
      nome: 'ÁGUA',
      descricao: 'Sinal utilizado para água potável e líquidos naturais.',
      categoria: 'Alimentação',
      video_arquivo: '/media/videos/agua.mp4',
      video_url: null,
      imagem_thumb: '/src/assets/images/sign_agua_1796438831849.jpg',
      configuracao_mao: 'Configuração em L (polegar e indicador estendidos)',
      ponto_articulacao: 'Queixo',
      movimento: 'Toque repetido da ponta do polegar no queixo',
    },
    {
      nome: 'CASA',
      descricao: 'Representa moradia, lar ou residência familiar.',
      categoria: 'Lar',
      video_arquivo: '/media/videos/casa.mp4',
      video_url: null,
      imagem_thumb: '/src/assets/images/sign_casa_1796438831567.jpg',
      configuracao_mao: 'Mãos planas abertas',
      ponto_articulacao: 'Espaço neutro acima da cabeça',
      movimento: 'Pontas dos dedos se encontram formando um telhado',
    },
    {
      nome: 'ESCOLA',
      descricao: 'Instituição de ensino básico, estudo e aprendizagem.',
      categoria: 'Educação',
      video_arquivo: '/media/videos/escola.mp4',
      video_url: null,
      imagem_thumb: '/src/assets/images/sign_escola_1796438832703.jpg',
      configuracao_mao: 'Mãos planas em apoio paralelo',
      ponto_articulacao: 'Espaço neutro à frente do corpo',
      movimento: 'Sinal composto de casa + livro aberto',
    },
    {
      nome: 'FAMÍLIA',
      descricao: 'Designa o núcleo familiar, parentes e convivência.',
      categoria: 'Família',
      video_arquivo: '/media/videos/familia.mp4',
      video_url: null,
      imagem_thumb: '/src/assets/images/sign_familia_1796438833240.jpg',
      configuracao_mao: 'Ambas as mãos em configuração F',
      ponto_articulacao: 'Espaço neutro à frente do tórax',
      movimento: 'Movimento semicircular simultâneo fechando o grupo',
    },
    {
      nome: 'ACESSIBILIDADE',
      descricao: 'Condição de alcance e uso autônomo de espaços e conteúdos.',
      categoria: 'Inclusão',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão dominante em A girando sobre a palma de apoio',
      ponto_articulacao: 'Espaço neutro',
      movimento: 'Movimento circular contínuo indicando abertura e acesso',
    },
    {
      nome: 'ALUNO',
      descricao: 'Estudante matriculado em escola, curso ou universidade.',
      categoria: 'Educação',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em A tocando o braço e apontando para pessoa',
      ponto_articulacao: 'Braço esquerdo e espaço neutro',
      movimento: 'Movimento curto do braço para frente',
    },
    {
      nome: 'BIBLIOTECA',
      descricao: 'Espaço universitário dedicado ao acervo de livros e pesquisa.',
      categoria: 'Universidade',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mãos planas em sequência de estantes',
      ponto_articulacao: 'Espaço neutro',
      movimento: 'Sinal de livro seguido de alinhamento lateral',
    },
    {
      nome: 'BOM DIA',
      descricao: 'Saudação cordial utilizada durante o período da manhã.',
      categoria: 'Cumprimentos',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em B próxima à boca + mão em D abrindo',
      ponto_articulacao: 'Face e espaço neutro frontal',
      movimento: 'Afastamento suave da boca seguido de elevação',
    },
    {
      nome: 'COMPUTADOR',
      descricao: 'Equipamento eletrônico usado para estudo, trabalho e programação.',
      categoria: 'Tecnologia',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em C realizando movimento circular',
      ponto_articulacao: 'Lateral da testa / espaço frontal',
      movimento: 'Giro suave seguido de simulação de digitação',
    },
    {
      nome: 'DICIONÁRIO',
      descricao: 'Obra de referência linguística para consulta de sinais e vocabulário.',
      categoria: 'Educação',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em D folheando a palma aberta oposta',
      ponto_articulacao: 'Palma da mão não dominante',
      movimento: 'Movimento alternado simulando consulta em páginas',
    },
    {
      nome: 'DIREITO',
      descricao: 'Área jurídica, normas sociais e garantias constitucionais.',
      categoria: 'Universidade',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em D apoiada verticalmente sobre o antebraço',
      ponto_articulacao: 'Antebraço / palma oposta',
      movimento: 'Movimento firme para baixo em linha reta',
    },
    {
      nome: 'ESTUDAR',
      descricao: 'Ato de dedicar-se à leitura, prática e aquisição de conhecimento.',
      categoria: 'Educação',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão dominante batendo suavemente na palma aberta',
      ponto_articulacao: 'Palma da mão de apoio',
      movimento: 'Batidas curtas e repetidas no centro da palma',
    },
    {
      nome: 'FACULDADE',
      descricao: 'Unidade acadêmica de ensino superior e formação profissional.',
      categoria: 'Universidade',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em F girando em círculo à frente do ombro',
      ponto_articulacao: 'Espaço neutro superior',
      movimento: 'Movimento circular ascendente',
    },
    {
      nome: 'GRATIDÃO',
      descricao: 'Sentimento de reconhecimento e agradecimento sincero.',
      categoria: 'Emoções',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão aberta com dedos unidos partindo da testa',
      ponto_articulacao: 'Testa / espaço frontal',
      movimento: 'Deslocamento suave para frente com leve inclinação',
    },
    {
      nome: 'HISTÓRIA',
      descricao: 'Ciência que estuda os acontecimentos humanos ao longo do tempo.',
      categoria: 'Educação',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em H realizando movimento helicoidal',
      ponto_articulacao: 'Espaço neutro frontal',
      movimento: 'Giro suave contínuo para frente',
    },
    {
      nome: 'INCLUSÃO',
      descricao: 'Integração plena de todas as pessoas na vida acadêmica e social.',
      categoria: 'Inclusão',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em garra trazendo para o interior da outra mão',
      ponto_articulacao: 'Espaço neutro à frente do tórax',
      movimento: 'Movimento de acolhimento para dentro do círculo',
    },
    {
      nome: 'LIBRAS',
      descricao: 'Língua Brasileira de Sinais, reconhecida pela Lei nº 10.436/2002.',
      categoria: 'Inclusão',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mãos abertas alternando movimentos circulares opostos',
      ponto_articulacao: 'Espaço neutro à frente do corpo',
      movimento: 'Rotação alternada dos punhos com dedos vibrantes',
    },
    {
      nome: 'MÃE',
      descricao: 'Figura materna, carinho e referência familiar.',
      categoria: 'Família',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em A tocando a face + sinal de mulher',
      ponto_articulacao: 'Bochecha',
      movimento: 'Deslize suave na bochecha seguido de beijo na mão',
    },
    {
      nome: 'NATAL',
      descricao: 'Capital do Rio Grande do Norte, sede do Campus Central da UFRN.',
      categoria: 'Geografia',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em N com movimento próximo ao queixo/sol',
      ponto_articulacao: 'Espaço neutro lateral',
      movimento: 'Movimento curto característico da região potiguar',
    },
    {
      nome: 'OBRIGADO',
      descricao: 'Expressão de agradecimento e cortesia no diálogo em Libras.',
      categoria: 'Cumprimentos',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão aberta tocando a testa e afastando-se',
      ponto_articulacao: 'Testa',
      movimento: 'Movimento reto para frente com expressão facial cordial',
    },
    {
      nome: 'PROFESSOR',
      descricao: 'Docente responsável pelo ensino, pesquisa e extensão universitária.',
      categoria: 'Educação',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em P alternando movimento para frente',
      ponto_articulacao: 'Espaço neutro na altura do ombro',
      movimento: 'Pequenos arcos repetidos para frente',
    },
    {
      nome: 'SAÚDE',
      descricao: 'Bem-estar físico, mental e atendimento hospitalar universitário.',
      categoria: 'Saúde',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Dedo médio tocando os dois lados do tórax',
      ponto_articulacao: 'Peito (esquerda e direita)',
      movimento: 'Toque alternado nos ombros/tórax',
    },
    {
      nome: 'TRABALHO',
      descricao: 'Atividade profissional, projeto ou dedicação laboral.',
      categoria: 'Sociedade',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Ambas as mãos em L com palmas para baixo',
      ponto_articulacao: 'Espaço neutro frontal',
      movimento: 'Movimento alternado para frente e para trás',
    },
    {
      nome: 'UFRN',
      descricao: 'Universidade Federal do Rio Grande do Norte — Campus Central em Natal.',
      categoria: 'Universidade',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Soletração rítmica U-F-R-N ou sinal composto institucional',
      ponto_articulacao: 'Espaço neutro à frente do ombro dominante',
      movimento: 'Transição fluida entre as configurações U, F, R e N',
    },
    {
      nome: 'UNIVERSIDADE',
      descricao: 'Instituição de ensino superior dedicada à ciência, cultura e extensão.',
      categoria: 'Universidade',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em U realizando arco ascendente',
      ponto_articulacao: 'Espaço neutro superior',
      movimento: 'Semicírculo firme da esquerda para a direita',
    },
    {
      nome: 'VIDA',
      descricao: 'Existência, vitalidade e trajetória humana.',
      categoria: 'Emoções',
      video_arquivo: null,
      video_url: null,
      imagem_thumb: null,
      configuracao_mao: 'Mão em V subindo ao longo do tronco',
      ponto_articulacao: 'Abdômen até o tórax',
      movimento: 'Movimento contínuo ascendente simbolizando vitalidade',
    },
  ];

  const insertStmt = db.prepare(`
    INSERT INTO sinais (
      nome,
      letra_inicial,
      descricao,
      categoria,
      video_arquivo,
      video_url,
      imagem_thumb,
      configuracao_mao,
      ponto_articulacao,
      movimento
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of initialSigns) {
    insertStmt.run(
      item.nome,
      extrairLetraInicial(item.nome),
      item.descricao,
      item.categoria,
      item.video_arquivo,
      item.video_url,
      item.imagem_thumb,
      item.configuracao_mao,
      item.ponto_articulacao,
      item.movimento,
    );
  }

  db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seed_done', '1')").run();
}
