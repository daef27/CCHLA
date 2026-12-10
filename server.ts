import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import JSZip from 'jszip';
import {
  db,
  DB_PATH,
  DEFAULT_PRESENTER_IMAGE,
  DEFAULT_SITE_LOGO,
  ensureBannerConfig,
  ensureDemoVideos,
  ensureAdminConfigColumns,
  ensureSinaisColumns,
  extractConfiguracoesMao,
  extrairLetraInicial,
  MEDIA_IMAGES_DIR,
  MEDIA_VIDEOS_DIR,
  ensureVisitasColumns,
  seedDatabaseIfEmpty,
  type AvaliacaoRecord,
  type SinalRecord,
  type VisitaRecord,
} from './server/db.ts';
import {
  extractBearerToken,
  getEnvPasscode,
  getSavedAdminConfig,
  hashPassword,
  isAdminConfigured,
  issueAdminToken,
  requireAdminAuth,
  verifyAdminToken,
  verifyAdminCredentials,
} from './server/auth.ts';

seedDatabaseIfEmpty();
ensureBannerConfig();
ensureAdminConfigColumns();
ensureSinaisColumns();
ensureVisitasColumns();
ensureDemoVideos();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '1mb' }));

// Safely validate external http/https video URLs
function validateVideoUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

// Safely validate uploaded local /media/videos/... path
function validateLocalVideoPath(rawPath: unknown): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('/media/videos/')) return null;
  const filename = path.basename(trimmed);
  if (!filename || !/^[a-zA-Z0-9._-]+\.(mp4|webm)$/i.test(filename)) {
    return null;
  }
  const resolved = path.resolve(MEDIA_VIDEOS_DIR, filename);
  if (!resolved.startsWith(MEDIA_VIDEOS_DIR + path.sep)) return null;
  return `/media/videos/${filename}`;
}

function deleteLocalVideoIfOwned(videoArquivo: string | null): void {
  if (!videoArquivo || !videoArquivo.startsWith('/media/videos/')) return;
  const filename = path.basename(videoArquivo);
  // Preserve seeded demo videos if referenced elsewhere, or remove only orphaned uploads
  const stillReferenced = db
    .prepare('SELECT COUNT(*) AS cnt FROM sinais WHERE video_arquivo = ?')
    .get(videoArquivo) as { cnt: number };
  if (stillReferenced.cnt > 0) return;

  const resolved = path.resolve(MEDIA_VIDEOS_DIR, filename);
  if (resolved.startsWith(MEDIA_VIDEOS_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup error
    }
  }
}

// Multer setup strictly confined to media/videos/
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(MEDIA_VIDEOS_DIR, { recursive: true });
    cb(null, MEDIA_VIDEOS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() === '.webm' ? '.webm' : '.mp4';
    const base = path
      .basename(file.originalname, path.extname(file.originalname))
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const suffix = crypto.randomBytes(4).toString('hex');
    cb(null, `${base || 'sinal'}-${Date.now()}-${suffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const validExt = ext === '.mp4' || ext === '.webm';
    const validMime = file.mimetype === 'video/mp4' || file.mimetype === 'video/webm';
    if (validExt && validMime) {
      cb(null, true);
    } else {
      cb(new Error('Formato inválido. Envie apenas arquivos de vídeo MP4 ou WebM.'));
    }
  },
});

// Serve media videos with range requests enabled (express.static handles ranges automatically)
app.use(
  '/media/videos',
  express.static(MEDIA_VIDEOS_DIR, {
    index: false,
    dotfiles: 'deny',
  }),
);

// Serve uploaded banner images
app.use(
  '/media/images',
  express.static(MEDIA_IMAGES_DIR, {
    index: false,
    dotfiles: 'deny',
  }),
);

// Multer setup strictly confined to media/images/
const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(MEDIA_IMAGES_DIR, { recursive: true });
    cb(null, MEDIA_IMAGES_DIR);
  },
  filename: (_req, file, cb) => {
    const rawExt = path.extname(file.originalname).toLowerCase();
    const ext = ['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif'].includes(rawExt) ? rawExt : '.jpg';
    const suffix = crypto.randomBytes(4).toString('hex');
    cb(null, `cm-${Date.now()}-${suffix}${ext}`);
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const validExt = ['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif'].includes(ext);
    const validMime =
      ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(
        file.mimetype.toLowerCase(),
      ) || file.mimetype.toLowerCase().startsWith('image/');
    if ((validExt && validMime) || (validExt && file.mimetype === 'application/octet-stream') || (!ext && validMime)) {
      cb(null, true);
    } else {
      cb(new Error('Formato inválido. Envie apenas fotos JPG, PNG, WebP, GIF ou AVIF.'));
    }
  },
});

function validateBannerImagePath(rawImg: unknown): string | null | undefined {
  if (rawImg === undefined) return undefined;
  if (rawImg === null) return null;
  if (typeof rawImg !== 'string') return null;
  const trimmed = rawImg.trim();
  if (!trimmed) return null;

  if (trimmed === DEFAULT_PRESENTER_IMAGE || trimmed === DEFAULT_SITE_LOGO) return trimmed;
  if (trimmed.startsWith('/media/images/')) {
    const filename = path.basename(trimmed);
    if (!filename || !/^[a-zA-Z0-9._-]+\.(jpg|jpeg|jfif|png|webp|gif|avif)$/i.test(filename)) {
      return null;
    }
    const resolved = path.resolve(MEDIA_IMAGES_DIR, filename);
    if (!resolved.startsWith(MEDIA_IMAGES_DIR + path.sep)) return null;
    return `/media/images/${filename}`;
  }
  return validateVideoUrl(trimmed);
}

function deleteLocalImageIfOwned(imgPath: string | null): void {
  if (!imgPath || !imgPath.startsWith('/media/images/')) return;
  const usedInSinais = db
    .prepare('SELECT COUNT(*) AS cnt FROM sinais WHERE imagem_cm = ?')
    .get(imgPath) as { cnt: number };
  if (usedInSinais.cnt > 0) return;

  const usedInCm = db
    .prepare('SELECT COUNT(*) AS cnt FROM cm_imagens WHERE imagem_path = ?')
    .get(imgPath) as { cnt: number };
  if (usedInCm.cnt > 0) return;

  const usedInBanner = db
    .prepare('SELECT COUNT(*) AS cnt FROM banner_config WHERE site_logo = ? OR presenter_image = ?')
    .get(imgPath, imgPath) as { cnt: number };
  if (usedInBanner.cnt > 0) return;

  const filename = path.basename(imgPath);
  const resolved = path.resolve(MEDIA_IMAGES_DIR, filename);
  if (resolved.startsWith(MEDIA_IMAGES_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // Ignore cleanup error
    }
  }
}

function getCmImagesMap(): Record<string, string> {
  const rows = db.prepare('SELECT cm_key, imagem_path FROM cm_imagens').all() as Array<{
    cm_key: string;
    imagem_path: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.cm_key] = r.imagem_path;
  }
  return map;
}

// Public API: get all CM images
app.get('/api/cm-imagens', (_req, res) => {
  res.json({ cmImages: getCmImagesMap() });
});

// Admin: upload/assign image for a CM key
app.put('/api/cm-imagens/:cmKey', requireAdminAuth, (req, res) => {
  const rawKey = decodeURIComponent(req.params.cmKey || '').trim();
  if (!rawKey || rawKey.length > 30 || !/^[a-zA-Z0-9À-ÿ _-]+$/.test(rawKey)) {
    res.status(400).json({ error: 'Identificador de Configuração de Mão (CM) inválido.' });
    return;
  }
  const validated = validateBannerImagePath(req.body?.imagem_path);
  if (!validated) {
    res.status(400).json({ error: 'Imagem de CM inválida. Envie uma imagem ou informe URL válida.' });
    return;
  }

  const prev = db.prepare('SELECT imagem_path FROM cm_imagens WHERE cm_key = ?').get(rawKey) as
    | { imagem_path: string }
    | undefined;

  db.prepare(
    `INSERT INTO cm_imagens (cm_key, imagem_path, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(cm_key) DO UPDATE SET imagem_path = excluded.imagem_path, updated_at = datetime('now')`,
  ).run(rawKey, validated);

  if (prev?.imagem_path && prev.imagem_path !== validated) {
    deleteLocalImageIfOwned(prev.imagem_path);
  }

  res.json({ cmImages: getCmImagesMap() });
});

// Admin: remove image for a CM key
app.delete('/api/cm-imagens/:cmKey', requireAdminAuth, (req, res) => {
  const rawKey = decodeURIComponent(req.params.cmKey || '').trim();
  const prev = db.prepare('SELECT imagem_path FROM cm_imagens WHERE cm_key = ?').get(rawKey) as
    | { imagem_path: string }
    | undefined;

  db.prepare('DELETE FROM cm_imagens WHERE cm_key = ?').run(rawKey);
  if (prev?.imagem_path) {
    deleteLocalImageIfOwned(prev.imagem_path);
  }

  res.json({ cmImages: getCmImagesMap() });
});

// Public API: get Hero Banner config
app.get('/api/banner', (_req, res) => {
  const row = ensureBannerConfig();
  res.json({
    banner: {
      presenter_video: row.presenter_video,
      presenter_video_url: row.presenter_video_url,
      show_presenter: Boolean(row.show_presenter),
      show_emblem: Boolean(row.show_emblem),
      emblem_title: row.emblem_title,
      emblem_subtitle: row.emblem_subtitle,
      site_logo: row.site_logo,
      show_logo: Boolean(row.show_logo),
    },
  });
});

// Admin: upload banner or logo image
app.post('/api/upload-image', requireAdminAuth, (req, res) => {
  uploadImage.single('image')(req, res, (err) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar a imagem.';
      res.status(400).json({ error: msg });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Nenhuma imagem selecionada.' });
      return;
    }
    res.status(201).json({
      image_path: `/media/images/${req.file.filename}`,
    });
  });
});

// Admin: update Hero Banner & Site Logo config
app.put('/api/banner', requireAdminAuth, (req, res) => {
  const current = ensureBannerConfig();

  let nextVideo = current.presenter_video;
  if (req.body?.presenter_video !== undefined) {
    nextVideo = req.body.presenter_video ? validateLocalVideoPath(req.body.presenter_video) : null;
  }

  let nextVideoUrl = current.presenter_video_url;
  if (req.body?.presenter_video_url !== undefined) {
    const rawUrl = typeof req.body.presenter_video_url === 'string' ? req.body.presenter_video_url.trim() : '';
    if (rawUrl) {
      const valid = validateVideoUrl(rawUrl);
      if (!valid) {
        res.status(400).json({ error: 'O link do vídeo do banner deve começar com http:// ou https://.' });
        return;
      }
      nextVideoUrl = valid;
    } else {
      nextVideoUrl = null;
    }
  }

  const nextSiteLogo =
    req.body?.site_logo !== undefined
      ? validateBannerImagePath(req.body.site_logo) ?? null
      : current.site_logo;

  if (
    req.body?.site_logo &&
    typeof req.body.site_logo === 'string' &&
    req.body.site_logo.trim() !== '' &&
    !nextSiteLogo
  ) {
    res.status(400).json({ error: 'Caminho ou URL do logotipo inválido.' });
    return;
  }

  const nextShowPresenter =
    typeof req.body?.show_presenter === 'boolean'
      ? req.body.show_presenter
        ? 1
        : 0
      : current.show_presenter;

  const nextShowEmblem =
    typeof req.body?.show_emblem === 'boolean'
      ? req.body.show_emblem
        ? 1
        : 0
      : current.show_emblem;

  const nextShowLogo =
    typeof req.body?.show_logo === 'boolean'
      ? req.body.show_logo
        ? 1
        : 0
      : current.show_logo;

  const nextTitle =
    typeof req.body?.emblem_title === 'string'
      ? req.body.emblem_title.trim().slice(0, 60) || 'LIBRAS'
      : current.emblem_title;

  const nextSubtitle =
    typeof req.body?.emblem_subtitle === 'string'
      ? req.body.emblem_subtitle.trim().slice(0, 160)
      : current.emblem_subtitle;

  db.prepare(
    `UPDATE banner_config
     SET presenter_image = NULL, presenter_video = ?, presenter_video_url = ?, show_presenter = ?, show_emblem = ?, emblem_title = ?, emblem_subtitle = ?, site_logo = ?, show_logo = ?
     WHERE id = 1`,
  ).run(nextVideo, nextVideoUrl, nextShowPresenter, nextShowEmblem, nextTitle, nextSubtitle, nextSiteLogo, nextShowLogo);

  if (current.presenter_video && current.presenter_video !== nextVideo) {
    deleteLocalVideoIfOwned(current.presenter_video);
  }
  if (current.presenter_image) {
    deleteLocalImageIfOwned(current.presenter_image);
  }
  if (current.site_logo && current.site_logo !== nextSiteLogo) {
    deleteLocalImageIfOwned(current.site_logo);
  }

  const updated = ensureBannerConfig();
  res.json({
    banner: {
      presenter_video: updated.presenter_video,
      presenter_video_url: updated.presenter_video_url,
      show_presenter: Boolean(updated.show_presenter),
      show_emblem: Boolean(updated.show_emblem),
      emblem_title: updated.emblem_title,
      emblem_subtitle: updated.emblem_subtitle,
      site_logo: updated.site_logo,
      show_logo: Boolean(updated.show_logo),
    },
  });
});

// Public API: list signs with optional ?letra=, ?q=, ?categoria=, ?cm=
app.get('/api/sinais', (req, res) => {
  const letraRaw = typeof req.query.letra === 'string' ? req.query.letra.trim().toUpperCase() : '';
  const queryRaw = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const categoriaRaw = typeof req.query.categoria === 'string' ? req.query.categoria.trim() : '';
  const cmRaw = typeof req.query.cm === 'string' ? req.query.cm.trim() : '';

  const conditions: string[] = [];
  const params: Array<string> = [];

  if (letraRaw && /^[A-Z]$/.test(letraRaw)) {
    conditions.push('s.letra_inicial = ?');
    params.push(letraRaw);
  }

  if (queryRaw) {
    conditions.push(
      "(LOWER(s.nome) LIKE LOWER(?) OR LOWER(s.descricao) LIKE LOWER(?) OR LOWER(COALESCE(s.configuracao_mao, '')) LIKE LOWER(?))",
    );
    params.push(`%${queryRaw}%`, `%${queryRaw}%`, `%${queryRaw}%`);
  }

  if (categoriaRaw && categoriaRaw !== 'Todas') {
    conditions.push('s.categoria = ?');
    params.push(categoriaRaw);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  let rows = db
    .prepare(
      `SELECT s.id, s.nome, s.letra_inicial, s.descricao, s.categoria, s.video_arquivo, s.video_url,
              s.imagem_thumb, s.imagem_cm, s.configuracao_mao, s.ponto_articulacao, s.movimento, s.data_cadastro,
              ROUND(AVG(a.nota), 1) AS media_nota,
              COUNT(a.id) AS total_avaliacoes
       FROM sinais s
       LEFT JOIN avaliacoes a ON a.sinal_id = s.id
       ${whereClause}
       GROUP BY s.id
       ORDER BY s.id ASC`,
    )
    .all(...params) as unknown as SinalRecord[];

  if (cmRaw) {
    const cmImages = getCmImagesMap();
    const cmTarget = cmRaw.toLowerCase();
    const matchedKeyImg = Object.entries(cmImages).find(
      ([k]) => k.toLowerCase() === cmTarget,
    )?.[1];

    rows = rows.filter((row) => {
      if (matchedKeyImg && row.imagem_cm === matchedKeyImg) {
        return true;
      }
      const detected = extractConfiguracoesMao(row.configuracao_mao).some(
        (code) => code.toLowerCase() === cmTarget,
      );
      if (detected) return true;
      if (cmTarget.length > 1 && row.configuracao_mao) {
        return row.configuracao_mao.toLowerCase().includes(cmTarget);
      }
      return false;
    });
  }

  res.json({ sinais: rows });
});

// Public API: stats (letters counts + CM counts + CM images + categories)
app.get('/api/stats', (_req, res) => {
  const byLetter = db
    .prepare('SELECT letra_inicial, COUNT(*) AS total FROM sinais GROUP BY letra_inicial')
    .all() as Array<{ letra_inicial: string; total: number }>;

  const categories = db
    .prepare('SELECT categoria, COUNT(*) AS total FROM sinais GROUP BY categoria ORDER BY categoria ASC')
    .all() as Array<{ categoria: string; total: number }>;

  const allCmaRows = db
    .prepare('SELECT configuracao_mao, imagem_cm FROM sinais')
    .all() as Array<{ configuracao_mao: string | null; imagem_cm: string | null }>;

  const totalRow = db.prepare('SELECT COUNT(*) AS total FROM sinais').get() as { total: number };
  const cmImages = getCmImagesMap();
  const imgToKeys = new Map<string, string[]>();
  for (const [key, imgPath] of Object.entries(cmImages)) {
    const list = imgToKeys.get(imgPath) || [];
    list.push(key);
    imgToKeys.set(imgPath, list);
  }

  const letterCounts: Record<string, number> = {};
  for (const row of byLetter) {
    letterCounts[row.letra_inicial] = row.total;
  }

  const cmCounts: Record<string, number> = {};
  for (const row of allCmaRows) {
    const rowCms = new Set(extractConfiguracoesMao(row.configuracao_mao));
    if (row.imagem_cm) {
      const mappedKeys = imgToKeys.get(row.imagem_cm);
      if (mappedKeys && mappedKeys.length > 0) {
        for (const k of mappedKeys) rowCms.add(k);
      }
    }
    for (const cm of rowCms) {
      cmCounts[cm] = (cmCounts[cm] || 0) + 1;
    }
  }

  res.json({
    total: totalRow.total,
    letterCounts,
    cmCounts,
    cmImages,
    categories,
  });
});

// Public API: get single sign by ID
app.get('/api/sinais/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Identificador de sinal inválido.' });
    return;
  }
  const row = db
    .prepare(
      `SELECT s.id, s.nome, s.letra_inicial, s.descricao, s.categoria, s.video_arquivo, s.video_url,
              s.imagem_thumb, s.imagem_cm, s.configuracao_mao, s.ponto_articulacao, s.movimento, s.data_cadastro,
              ROUND(AVG(a.nota), 1) AS media_nota,
              COUNT(a.id) AS total_avaliacoes
       FROM sinais s
       LEFT JOIN avaliacoes a ON a.sinal_id = s.id
       WHERE s.id = ?
       GROUP BY s.id`,
    )
    .get(id) as SinalRecord | undefined;

  if (!row) {
    res.status(404).json({ error: 'Sinal não encontrado.' });
    return;
  }
  res.json({ sinal: row });
});

// Public API: get sign ratings and reviews
app.get('/api/sinais/:id/avaliacoes', (req, res) => {
  const sinalId = Number(req.params.id);
  if (!Number.isInteger(sinalId) || sinalId <= 0) {
    res.status(400).json({ error: 'Identificador de sinal inválido.' });
    return;
  }

  const summary = db
    .prepare(
      'SELECT ROUND(AVG(nota), 1) AS media_nota, COUNT(id) AS total_avaliacoes FROM avaliacoes WHERE sinal_id = ?',
    )
    .get(sinalId) as { media_nota: number | null; total_avaliacoes: number };

  const avaliacoes = db
    .prepare(
      `SELECT id, sinal_id, autor, nota, comentario, data_avaliacao
       FROM avaliacoes
       WHERE sinal_id = ?
       ORDER BY id DESC
       LIMIT 100`,
    )
    .all(sinalId) as unknown as AvaliacaoRecord[];

  res.json({
    media_nota: summary?.media_nota ?? null,
    total_avaliacoes: summary?.total_avaliacoes ?? 0,
    avaliacoes,
  });
});

// Public API: submit rating and review for a sign
app.post('/api/sinais/:id/avaliacoes', (req, res) => {
  const sinalId = Number(req.params.id);
  if (!Number.isInteger(sinalId) || sinalId <= 0) {
    res.status(400).json({ error: 'Identificador de sinal inválido.' });
    return;
  }

  const existingSign = db.prepare('SELECT id FROM sinais WHERE id = ?').get(sinalId) as
    | { id: number }
    | undefined;
  if (!existingSign) {
    res.status(404).json({ error: 'Sinal não encontrado.' });
    return;
  }

  const nota = Number(req.body?.nota);
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
    res.status(400).json({ error: 'Escolha uma nota de 1 a 5 estrelas.' });
    return;
  }

  const autorRaw = typeof req.body?.autor === 'string' ? req.body.autor.trim().slice(0, 60) : '';
  const autor = autorRaw || 'Visitante';

  const comentarioRaw =
    typeof req.body?.comentario === 'string' ? req.body.comentario.trim().slice(0, 500) : '';
  const comentario = comentarioRaw || null;

  const result = db
    .prepare('INSERT INTO avaliacoes (sinal_id, autor, nota, comentario) VALUES (?, ?, ?, ?)')
    .run(sinalId, autor, nota, comentario);

  const inserted = db
    .prepare('SELECT id, sinal_id, autor, nota, comentario, data_avaliacao FROM avaliacoes WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as unknown as AvaliacaoRecord;

  const summary = db
    .prepare(
      'SELECT ROUND(AVG(nota), 1) AS media_nota, COUNT(id) AS total_avaliacoes FROM avaliacoes WHERE sinal_id = ?',
    )
    .get(sinalId) as { media_nota: number | null; total_avaliacoes: number };

  res.status(201).json({
    avaliacao: inserted,
    media_nota: summary?.media_nota ?? nota,
    total_avaliacoes: summary?.total_avaliacoes ?? 1,
  });
});

// Admin: list all received reviews
app.get('/api/avaliacoes', requireAdminAuth, (_req, res) => {
  const avaliacoes = db
    .prepare(
      `SELECT a.id, a.sinal_id, s.nome AS sinal_nome, a.autor, a.nota, a.comentario, a.data_avaliacao
       FROM avaliacoes a
       INNER JOIN sinais s ON s.id = a.sinal_id
       ORDER BY a.id DESC
       LIMIT 200`,
    )
    .all() as unknown as AvaliacaoRecord[];

  res.json({ avaliacoes });
});

// Admin: delete a review
app.delete('/api/avaliacoes/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Identificador de avaliação inválido.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM avaliacoes WHERE id = ?').get(id) as
    | { id: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Avaliação não encontrada.' });
    return;
  }

  db.prepare('DELETE FROM avaliacoes WHERE id = ?').run(id);
  res.json({ deleted: true, id });
});

// Public API: record anonymous site/app entry with region & device info
app.post('/api/visitas', (req, res) => {
  const rawVisitorId = typeof req.body?.visitor_id === 'string' ? req.body.visitor_id.trim() : '';
  const visitorId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId)
    ? rawVisitorId
    : `anon-${crypto.randomBytes(6).toString('hex')}`;

  const rawRegionHeader =
    (typeof req.headers['x-appengine-region'] === 'string' && req.headers['x-appengine-region']) ||
    (typeof req.headers['x-vercel-ip-country-region'] === 'string' &&
      req.headers['x-vercel-ip-country-region']) ||
    (typeof req.headers['cf-region-code'] === 'string' && req.headers['cf-region-code']) ||
    '';
  const rawCityHeader =
    (typeof req.headers['x-appengine-city'] === 'string' && req.headers['x-appengine-city']) ||
    (typeof req.headers['x-vercel-ip-city'] === 'string' && req.headers['x-vercel-ip-city']) ||
    '';
  const rawCountryHeader =
    (typeof req.headers['x-appengine-country'] === 'string' && req.headers['x-appengine-country']) ||
    (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry']) ||
    (typeof req.headers['x-vercel-ip-country'] === 'string' && req.headers['x-vercel-ip-country']) ||
    'BR';

  const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone.trim().slice(0, 64) : '';
  const cleanCity = rawCityHeader ? decodeURIComponent(rawCityHeader).trim().slice(0, 60) : null;
  const cleanCountry = rawCountryHeader.trim().toUpperCase().slice(0, 8) || 'BR';
  const cleanRegion = rawRegionHeader.trim().toUpperCase().slice(0, 32);

  const rnCities = ['natal', 'mossoro', 'mossoró', 'parnamirim', 'caico', 'caicó', 'macaiba', 'macaíba', 'ceara-mirim', 'currais novos', 'assu', 'açu'];
  let estado = 'Não identificado';
  if (cleanRegion && /^[A-Z]{2}$/.test(cleanRegion)) {
    estado = cleanRegion;
  } else if (cleanCity && rnCities.includes(cleanCity.toLowerCase())) {
    estado = 'RN';
  } else if (timezone === 'America/Fortaleza') {
    estado = 'RN / Nordeste';
  } else if (cleanCountry === 'BR') {
    estado = 'Brasil (outro estado)';
  }

  const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].toLowerCase() : '';
  const rawDispositivo = typeof req.body?.dispositivo === 'string' ? req.body.dispositivo.trim() : '';
  let dispositivo = 'Computador';
  if (rawDispositivo === 'Celular' || rawDispositivo === 'Tablet' || rawDispositivo === 'Computador') {
    dispositivo = rawDispositivo;
  } else if (/ipad|tablet/.test(ua)) {
    dispositivo = 'Tablet';
  } else if (/mobile|iphone|android/.test(ua)) {
    dispositivo = 'Celular';
  }

  let navegador = 'Outro';
  if (ua.includes('edg/')) navegador = 'Edge';
  else if (ua.includes('opr/') || ua.includes('opera')) navegador = 'Opera';
  else if (ua.includes('chrome/') && !ua.includes('edg/')) navegador = 'Chrome';
  else if (ua.includes('firefox/')) navegador = 'Firefox';
  else if (ua.includes('safari/') && !ua.includes('chrome/')) navegador = 'Safari';

  let sistema = 'Outro';
  if (ua.includes('android')) sistema = 'Android';
  else if (/iphone|ipad|ipod/.test(ua)) sistema = 'iOS';
  else if (ua.includes('windows')) sistema = 'Windows';
  else if (ua.includes('mac os') || ua.includes('macintosh')) sistema = 'macOS';
  else if (ua.includes('linux')) sistema = 'Linux';

  const rawIdioma =
    typeof req.body?.idioma === 'string' && req.body.idioma.trim()
      ? req.body.idioma.trim().slice(0, 16)
      : typeof req.headers['accept-language'] === 'string'
        ? req.headers['accept-language'].split(',')[0]?.trim().slice(0, 16) || 'pt-BR'
        : 'pt-BR';

  const modoAcesso = req.body?.modo_acesso === 'App (PWA)' ? 'App (PWA)' : 'Site Web';

  db.prepare(
    `INSERT INTO visitas (visitor_id, estado, cidade, pais, dispositivo, navegador, sistema, idioma, fuso_horario, modo_acesso)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    visitorId,
    estado,
    cleanCity,
    cleanCountry,
    dispositivo,
    navegador,
    sistema,
    rawIdioma,
    timezone || null,
    modoAcesso,
  );

  res.status(201).json({ ok: true });
});

// Admin: analytics summary (visitors, RN breakdown, total entries)
app.get('/api/visitas/resumo', requireAdminAuth, (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
         COUNT(*) AS total_acessos,
         COUNT(DISTINCT visitor_id) AS pessoas_unicas,
         SUM(CASE WHEN date(data_acesso) = date('now') THEN 1 ELSE 0 END) AS acessos_hoje,
         SUM(CASE WHEN UPPER(estado) = 'RN' OR estado LIKE 'RN%' THEN 1 ELSE 0 END) AS acessos_rn,
         COUNT(DISTINCT CASE WHEN UPPER(estado) = 'RN' OR estado LIKE 'RN%' THEN visitor_id END) AS pessoas_rn,
         SUM(CASE WHEN modo_acesso = 'App (PWA)' THEN 1 ELSE 0 END) AS acessos_app
       FROM visitas`,
    )
    .get() as {
    total_acessos: number;
    pessoas_unicas: number;
    acessos_hoje: number | null;
    acessos_rn: number | null;
    pessoas_rn: number;
    acessos_app: number | null;
  };

  const porEstado = db
    .prepare(
      `SELECT estado, COUNT(*) AS acessos, COUNT(DISTINCT visitor_id) AS pessoas
       FROM visitas
       GROUP BY estado
       ORDER BY acessos DESC
       LIMIT 20`,
    )
    .all() as Array<{ estado: string; acessos: number; pessoas: number }>;

  const porDispositivo = db
    .prepare(
      `SELECT dispositivo, COUNT(*) AS acessos
       FROM visitas
       GROUP BY dispositivo
       ORDER BY acessos DESC`,
    )
    .all() as Array<{ dispositivo: string; acessos: number }>;

  const pessoasLista = db
    .prepare(
      `SELECT
         v.visitor_id,
         COUNT(*) AS total_entradas,
         MAX(v.data_acesso) AS ultimo_acesso,
         MIN(v.data_acesso) AS primeiro_acesso,
         (SELECT estado FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS estado,
         (SELECT cidade FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS cidade,
         (SELECT dispositivo FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS dispositivo,
         (SELECT navegador FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS navegador,
         (SELECT sistema FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS sistema,
         (SELECT idioma FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS idioma,
         (SELECT modo_acesso FROM visitas WHERE visitor_id = v.visitor_id ORDER BY id DESC LIMIT 1) AS modo_acesso
       FROM visitas v
       GROUP BY v.visitor_id
       ORDER BY MAX(v.id) DESC
       LIMIT 50`,
    )
    .all() as Array<{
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
  }>;

  const recentes = db
    .prepare(
      `SELECT id, visitor_id, estado, cidade, pais, dispositivo, navegador, sistema, idioma, fuso_horario, modo_acesso, data_acesso
       FROM visitas
       ORDER BY id DESC
       LIMIT 30`,
    )
    .all() as unknown as VisitaRecord[];

  res.json({
    resumo: {
      total_acessos: totals?.total_acessos ?? 0,
      pessoas_unicas: totals?.pessoas_unicas ?? 0,
      acessos_hoje: totals?.acessos_hoje ?? 0,
      acessos_rn: totals?.acessos_rn ?? 0,
      pessoas_rn: totals?.pessoas_rn ?? 0,
      acessos_app: totals?.acessos_app ?? 0,
      por_estado: porEstado,
      por_dispositivo: porDispositivo,
      pessoas: pessoasLista.map((p) => ({
        ...p,
        visitor_id: p.visitor_id.slice(0, 10),
      })),
      recentes: recentes.map((r) => ({
        ...r,
        visitor_id: r.visitor_id.slice(0, 10),
      })),
    },
  });
});

// Admin: reset visit stats
app.delete('/api/visitas', requireAdminAuth, (_req, res) => {
  db.prepare('DELETE FROM visitas').run();
  res.json({ cleared: true });
});

// Admin Auth status
app.get('/api/admin/status', (req, res) => {
  const status = isAdminConfigured();
  const token = extractBearerToken(req);
  const authenticated = verifyAdminToken(token);
  res.json({
    configured: status.configured,
    envManaged: status.envManaged,
    authenticated,
  });
});

// First-run atomic admin credential claim (only active when ADMIN_PASSCODE is unset and no hash exists yet)
app.post('/api/admin/bootstrap', (req, res) => {
  if (getEnvPasscode().length > 0) {
    res.status(409).json({ error: 'O acesso administrativo é gerenciado pelas configurações do servidor.' });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || username.length > 50) {
    res.status(400).json({ error: 'Informe um nome de usuário com até 50 caracteres.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Defina uma senha administrativa com pelo menos 6 caracteres.' });
    return;
  }

  const existing = getSavedAdminConfig();
  if (existing) {
    res.status(409).json({ error: 'A senha administrativa já foi configurada. Utilize o login.' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  try {
    db.prepare('INSERT INTO admin_config (id, username, password_hash, salt) VALUES (1, ?, ?, ?)').run(
      username,
      hash,
      salt,
    );
  } catch {
    res.status(409).json({ error: 'O acesso administrativo já foi configurado.' });
    return;
  }

  const token = issueAdminToken();
  res.status(201).json({ token });
});

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const status = isAdminConfigured();
  if (!status.configured) {
    res.status(400).json({ error: 'Nenhuma senha administrativa configurada ainda.' });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password || !verifyAdminCredentials(username, password)) {
    res.status(401).json({ error: 'Nome de usuário ou senha incorretos.' });
    return;
  }

  const token = issueAdminToken();
  res.json({ token });
});

// Admin: Upload MP4 Video
app.post('/api/upload-video', requireAdminAuth, (req, res) => {
  upload.single('video')(req, res, (err) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar o vídeo MP4.';
      res.status(400).json({ error: msg });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Nenhum arquivo de vídeo selecionado.' });
      return;
    }
    res.status(201).json({
      video_arquivo: `/media/videos/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
    });
  });
});

// Admin: Create Sign
app.post('/api/sinais', requireAdminAuth, (req, res) => {
  const nome = typeof req.body?.nome === 'string' ? req.body.nome.trim().toUpperCase() : '';
  const descricao = typeof req.body?.descricao === 'string' ? req.body.descricao.trim() : '';
  const categoria = typeof req.body?.categoria === 'string' ? req.body.categoria.trim() : '';
  const configuracaoMao =
    typeof req.body?.configuracao_mao === 'string' ? req.body.configuracao_mao.trim() || null : null;
  const pontoArticulacao =
    typeof req.body?.ponto_articulacao === 'string' ? req.body.ponto_articulacao.trim() || null : null;
  const movimento = typeof req.body?.movimento === 'string' ? req.body.movimento.trim() || null : null;

  if (!nome || nome.length < 2) {
    res.status(400).json({ error: 'Informe o nome do sinal (mínimo de 2 caracteres).' });
    return;
  }
  if (!descricao || descricao.length < 4) {
    res.status(400).json({ error: 'Informe uma descrição clara do sinal.' });
    return;
  }
  if (!categoria) {
    res.status(400).json({ error: 'Selecione ou informe a categoria do sinal.' });
    return;
  }

  const videoArquivo = validateLocalVideoPath(req.body?.video_arquivo);
  const rawVideoUrl = typeof req.body?.video_url === 'string' ? req.body.video_url.trim() : '';
  const videoUrl = rawVideoUrl ? validateVideoUrl(rawVideoUrl) : null;
  if (rawVideoUrl && !videoUrl) {
    res.status(400).json({ error: 'O link externo do vídeo deve começar com http:// ou https://.' });
    return;
  }

  const imagemCm =
    req.body?.imagem_cm !== undefined ? validateBannerImagePath(req.body.imagem_cm) ?? null : null;
  if (
    req.body?.imagem_cm &&
    typeof req.body.imagem_cm === 'string' &&
    req.body.imagem_cm.trim() !== '' &&
    !imagemCm
  ) {
    res.status(400).json({ error: 'Caminho ou URL da imagem de CM inválido.' });
    return;
  }

  const letraInicial = extrairLetraInicial(nome);
  const result = db
    .prepare(
      `INSERT INTO sinais (
        nome, letra_inicial, descricao, categoria, video_arquivo, video_url,
        imagem_thumb, imagem_cm, configuracao_mao, ponto_articulacao, movimento
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
    )
    .run(nome, letraInicial, descricao, categoria, videoArquivo, videoUrl, imagemCm, configuracaoMao, pontoArticulacao, movimento);

  const created = db
    .prepare('SELECT * FROM sinais WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as unknown as SinalRecord;

  res.status(201).json({ sinal: created });
});

// Admin: Update Sign
app.put('/api/sinais/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Identificador de sinal inválido.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM sinais WHERE id = ?').get(id) as SinalRecord | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Sinal não encontrado.' });
    return;
  }

  const nome = typeof req.body?.nome === 'string' ? req.body.nome.trim().toUpperCase() : existing.nome;
  const descricao =
    typeof req.body?.descricao === 'string' ? req.body.descricao.trim() : existing.descricao;
  const categoria =
    typeof req.body?.categoria === 'string' ? req.body.categoria.trim() : existing.categoria;
  const configuracaoMao =
    req.body?.configuracao_mao !== undefined
      ? typeof req.body.configuracao_mao === 'string'
        ? req.body.configuracao_mao.trim() || null
        : null
      : existing.configuracao_mao;
  const pontoArticulacao =
    req.body?.ponto_articulacao !== undefined
      ? typeof req.body.ponto_articulacao === 'string'
        ? req.body.ponto_articulacao.trim() || null
        : null
      : existing.ponto_articulacao;
  const movimento =
    req.body?.movimento !== undefined
      ? typeof req.body.movimento === 'string'
        ? req.body.movimento.trim() || null
        : null
      : existing.movimento;

  if (!nome || nome.length < 2 || !descricao || !categoria) {
    res.status(400).json({ error: 'Nome, descrição e categoria são obrigatórios.' });
    return;
  }

  let videoArquivo = existing.video_arquivo;
  if (req.body?.video_arquivo !== undefined) {
    if (req.body.video_arquivo === null || req.body.video_arquivo === '') {
      videoArquivo = null;
    } else {
      const validatedVideo = validateLocalVideoPath(req.body.video_arquivo);
      if (!validatedVideo) {
        res.status(400).json({ error: 'Caminho do vídeo local inválido.' });
        return;
      }
      videoArquivo = validatedVideo;
    }
  }

  let videoUrl = existing.video_url;
  if (req.body?.video_url !== undefined) {
    const rawUrl = typeof req.body.video_url === 'string' ? req.body.video_url.trim() : '';
    if (rawUrl) {
      const valid = validateVideoUrl(rawUrl);
      if (!valid) {
        res.status(400).json({ error: 'O link externo do vídeo deve começar com http:// ou https://.' });
        return;
      }
      videoUrl = valid;
    } else {
      videoUrl = null;
    }
  }

  let imagemCm = existing.imagem_cm ?? null;
  if (req.body?.imagem_cm !== undefined) {
    imagemCm = req.body.imagem_cm ? validateBannerImagePath(req.body.imagem_cm) ?? null : null;
    if (
      req.body.imagem_cm &&
      typeof req.body.imagem_cm === 'string' &&
      req.body.imagem_cm.trim() !== '' &&
      !imagemCm
    ) {
      res.status(400).json({ error: 'Caminho ou URL da imagem de CM inválido.' });
      return;
    }
  }

  const letraInicial = extrairLetraInicial(nome);
  db.prepare(
    `UPDATE sinais
     SET nome = ?, letra_inicial = ?, descricao = ?, categoria = ?, video_arquivo = ?,
         video_url = ?, imagem_cm = ?, configuracao_mao = ?, ponto_articulacao = ?, movimento = ?
     WHERE id = ?`,
  ).run(
    nome,
    letraInicial,
    descricao,
    categoria,
    videoArquivo,
    videoUrl,
    imagemCm,
    configuracaoMao,
    pontoArticulacao,
    movimento,
    id,
  );

  if (existing.video_arquivo && existing.video_arquivo !== videoArquivo) {
    deleteLocalVideoIfOwned(existing.video_arquivo);
  }
  if (existing.imagem_cm && existing.imagem_cm !== imagemCm) {
    deleteLocalImageIfOwned(existing.imagem_cm);
  }

  const updated = db.prepare('SELECT * FROM sinais WHERE id = ?').get(id) as unknown as SinalRecord;
  res.json({ sinal: updated });
});

// Admin: Delete Sign
app.delete('/api/sinais/:id', requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Identificador de sinal inválido.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM sinais WHERE id = ?').get(id) as SinalRecord | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Sinal não encontrado.' });
    return;
  }

  db.prepare('DELETE FROM sinais WHERE id = ?').run(id);
  deleteLocalVideoIfOwned(existing.video_arquivo);
  deleteLocalImageIfOwned(existing.imagem_cm ?? null);
  res.json({ deleted: true, id });
});

// Admin: Clear all signs from dictionary
app.delete('/api/sinais', requireAdminAuth, (_req, res) => {
  const allRows = db
    .prepare('SELECT video_arquivo FROM sinais WHERE video_arquivo IS NOT NULL')
    .all() as Array<{ video_arquivo: string | null }>;

  const bannerRow = db.prepare('SELECT presenter_video FROM banner_config WHERE id = 1').get() as
    | { presenter_video: string | null }
    | undefined;
  const activeBannerVideo = bannerRow?.presenter_video ?? null;

  db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seed_done', '1')").run();
  db.prepare('DELETE FROM sinais').run();

  for (const row of allRows) {
    if (row.video_arquivo && row.video_arquivo !== activeBannerVideo) {
      deleteLocalVideoIfOwned(row.video_arquivo);
    }
  }

  res.json({ cleared: true });
});

// Admin: Export full backup archive (.zip) with signs, CM photos, videos, reviews, and SQLite DB
app.get('/api/admin/export-zip', requireAdminAuth, async (_req, res) => {
  try {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch {
      // Ignore checkpoint errors if WAL is inactive
    }

    const zip = new JSZip();
    const sinais = db.prepare('SELECT * FROM sinais ORDER BY id ASC').all() as unknown as SinalRecord[];
    const avaliacoes = db.prepare('SELECT * FROM avaliacoes ORDER BY id ASC').all() as unknown as AvaliacaoRecord[];
    const cmImages = getCmImagesMap();
    const banner = ensureBannerConfig();

    zip.file('dados/sinais.json', JSON.stringify(sinais, null, 2));
    zip.file('dados/cm-imagens.json', JSON.stringify(cmImages, null, 2));
    zip.file('dados/banner.json', JSON.stringify(banner, null, 2));
    zip.file('dados/avaliacoes.json', JSON.stringify(avaliacoes, null, 2));

    const escapeCsv = (val: string | number | null | undefined) => {
      const str = val == null ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const csvHeader = [
      'ID',
      'Nome',
      'Letra Inicial',
      'Categoria',
      'Descricao',
      'Configuracao de Mao (CM)',
      'Ponto de Articulacao',
      'Movimento',
      'Video Arquivo',
      'Video URL',
      'Imagem CM',
      'Data Cadastro',
    ].join(';');
    const csvRows = sinais.map((s) =>
      [
        escapeCsv(s.id),
        escapeCsv(s.nome),
        escapeCsv(s.letra_inicial),
        escapeCsv(s.categoria),
        escapeCsv(s.descricao),
        escapeCsv(s.configuracao_mao),
        escapeCsv(s.ponto_articulacao),
        escapeCsv(s.movimento),
        escapeCsv(s.video_arquivo),
        escapeCsv(s.video_url),
        escapeCsv(s.imagem_cm ?? ''),
        escapeCsv(s.data_cadastro),
      ].join(';'),
    );
    zip.file('dados/sinais.csv', `\uFEFF${[csvHeader, ...csvRows].join('\n')}`);

    if (fs.existsSync(DB_PATH)) {
      zip.file('db.sqlite3', fs.readFileSync(DB_PATH));
    }

    if (fs.existsSync(MEDIA_IMAGES_DIR)) {
      for (const file of fs.readdirSync(MEDIA_IMAGES_DIR)) {
        const full = path.join(MEDIA_IMAGES_DIR, file);
        if (fs.statSync(full).isFile()) {
          zip.file(`media/images/${file}`, fs.readFileSync(full));
        }
      }
    }

    if (fs.existsSync(MEDIA_VIDEOS_DIR)) {
      for (const file of fs.readdirSync(MEDIA_VIDEOS_DIR)) {
        const full = path.join(MEDIA_VIDEOS_DIR, file);
        if (fs.statSync(full).isFile()) {
          zip.file(`media/videos/${file}`, fs.readFileSync(full));
        }
      }
    }

    // Include project source and config files (excluding node_modules, dist, .git, secrets, and already-added media/db)
    const rootDir = process.cwd();
    const skippedNames = new Set([
      'node_modules',
      'dist',
      'dev-dist',
      '.git',
      '.aistudio',
      'media',
      'db.sqlite3',
      'db.sqlite3-wal',
      'db.sqlite3-shm',
      '.env',
      '.env.local',
    ]);
    const addProjectDirToZip = (dir: string, relPrefix: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (skippedNames.has(entry.name)) continue;
        const fullPath = path.join(dir, entry.name);
        const zipRelPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          addProjectDirToZip(fullPath, zipRelPath);
        } else if (entry.isFile()) {
          zip.file(zipRelPath, fs.readFileSync(fullPath));
        }
      }
    };
    addProjectDirToZip(rootDir, '');

    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dicionario-libras-arquivos-${stamp}.zip"`,
    );
    res.send(buffer);
  } catch (err) {
    console.error('Erro ao gerar arquivo ZIP:', err);
    res.status(500).json({ error: 'Falha ao gerar o arquivo de backup ZIP.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UFRN Dicionário de Libras ativo em http://localhost:${PORT}`);
  });
}

startServer();
