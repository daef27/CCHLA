import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Crop,
  Download,
  Edit3,
  Eye,
  Film,
  Globe,
  Hand,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { type ChangeEvent, type FormEvent, useEffect, useMemo, useState } from 'react';
import { type Avaliacao, type BannerConfig, ALPHABET, DEFAULT_CATEGORIES, EXTRA_HANDSHAPES, extractConfiguracoesMao, type Sinal, type VisitasResumo } from '../types';
import { CmChartCropper } from './CmChartCropper';

interface AdminPanelProps {
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  initialEditSign: Sinal | null;
  onClearInitialEdit: () => void;
  initialTab?: 'sinais' | 'cm';
  onViewSign: (sinal: Sinal) => void;
  onDataChanged: () => void;
  onBackToSite?: () => void;
}

interface AdminStatus {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
}

function previewInitialLetter(nome: string): string {
  const clean = nome
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const match = clean.match(/[A-Z]/);
  return match ? match[0] : '—';
}

export function AdminPanel({
  adminToken,
  onSetAdminToken,
  initialEditSign,
  onClearInitialEdit,
  initialTab,
  onViewSign,
  onDataChanged,
  onBackToSite,
}: AdminPanelProps) {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');

  // Admin records state
  const [sinais, setSinais] = useState<Sinal[]>([]);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableFilter, setTableFilter] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState('Educação');
  const [customCategoria, setCustomCategoria] = useState('');
  const [descricao, setDescricao] = useState('');
  const [configuracaoMao, setConfiguracaoMao] = useState('');
  const [imagemCm, setImagemCm] = useState<string | null>(null);
  const [uploadingSignCmImage, setUploadingSignCmImage] = useState(false);
  const [pontoArticulacao, setPontoArticulacao] = useState('');
  const [movimento, setMovimento] = useState('');
  const [videoMode, setVideoMode] = useState<'upload' | 'url'>('upload');
  const [videoArquivo, setVideoArquivo] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Admin active section tab & Banner config state
  const [adminTab, setAdminTab] = useState<'sinais' | 'cm' | 'banner' | 'avaliacoes' | 'visitas'>(
    initialTab || 'sinais',
  );
  const [selectedAdminCM, setSelectedAdminCM] = useState<string>('');
  const [cmImages, setCmImages] = useState<Record<string, string>>({});
  const [cmImageTargetKey, setCmImageTargetKey] = useState<string>('A');
  const [cmUrlInput, setCmUrlInput] = useState<string>('');
  const [newHandshapeInput, setNewHandshapeInput] = useState<string>('');
  const [addedHandshapes, setAddedHandshapes] = useState<string[]>([]);
  const [showChartCropper, setShowChartCropper] = useState(false);
  const [uploadingGlobalCmImage, setUploadingGlobalCmImage] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setAdminTab(initialTab);
    }
  }, [initialTab]);
  const [cmDrafts, setCmDrafts] = useState<Record<number, string>>({});
  const [savingCmId, setSavingCmId] = useState<number | null>(null);
  const [avaliacoes, setAvaliacoes] = useState<Avaliacao[]>([]);
  const [avaliacoesLoading, setAvaliacoesLoading] = useState(false);
  const [visitasResumo, setVisitasResumo] = useState<VisitasResumo | null>(null);
  const [visitasLoading, setVisitasLoading] = useState(false);
  const [confirmClearVisitas, setConfirmClearVisitas] = useState(false);
  const [bannerForm, setBannerForm] = useState<BannerConfig>({
    presenter_video: '/media/videos/amor.mp4',
    presenter_video_url: null,
    show_presenter: true,
    show_emblem: true,
    emblem_title: 'LIBRAS',
    emblem_subtitle: 'Uma língua, uma ponte para inclusão.',
    site_logo: '/assets/aistudio/Imagem_ChatGPT_5_12_2026__15_07_44_e6952bff.webp',
    show_logo: true,
  });
  const [uploadingBannerVideo, setUploadingBannerVideo] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [downloadingArchive, setDownloadingArchive] = useState(false);
  const [zipDownloadInfo, setZipDownloadInfo] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    return () => {
      if (zipDownloadInfo?.url) {
        URL.revokeObjectURL(zipDownloadInfo.url);
      }
    };
  }, [zipDownloadInfo]);

  const handleDownloadAllArchive = async () => {
    if (!adminToken || downloadingArchive) return;
    setDownloadingArchive(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/export-zip', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        let errMsg = 'Erro ao baixar arquivo completo.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) errMsg = data.error;
        } catch {
          // Ignore non-JSON error body
        }
        setFeedback({ type: 'error', message: errMsg });
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const filename = `dicionario-libras-arquivos-${new Date().toISOString().slice(0, 10)}.zip`;
      setZipDownloadInfo((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return { url, name: filename };
      });
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setFeedback({
        type: 'success',
        message: 'Arquivo ZIP completo pronto e download iniciado!',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Falha de conexão ao baixar o arquivo completo.' });
    } finally {
      setDownloadingArchive(false);
    }
  };

  const fetchAuthStatus = async () => {
    setAuthLoading(true);
    try {
      const res = await fetch('/api/admin/status', {
        headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
      });
      const data = (await res.json()) as AdminStatus;
      setStatus(data);
      if (adminToken && !data.authenticated) {
        onSetAdminToken(null);
      }
    } catch {
      setAuthError('Não foi possível verificar o status administrativo.');
    } finally {
      setAuthLoading(false);
    }
  };

  const fetchAllSigns = async () => {
    setTableLoading(true);
    try {
      const res = await fetch('/api/sinais');
      const data = (await res.json()) as { sinais: Sinal[] };
      setSinais(data.sinais || []);
    } catch {
      setFeedback({ type: 'error', message: 'Erro ao carregar os registros do banco SQLite.' });
    } finally {
      setTableLoading(false);
    }
  };

  const fetchBannerConfig = async () => {
    try {
      const res = await fetch('/api/banner');
      if (!res.ok) return;
      const data = (await res.json()) as { banner: BannerConfig };
      if (data.banner) setBannerForm(data.banner);
    } catch {
      // Keep default
    }
  };

  const fetchAllReviews = async (tokenOverride?: string) => {
    const token = tokenOverride ?? adminToken;
    if (!token) return;
    setAvaliacoesLoading(true);
    try {
      const res = await fetch('/api/avaliacoes', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { avaliacoes: Avaliacao[] };
      setAvaliacoes(data.avaliacoes || []);
    } catch {
      // Ignore transient error
    } finally {
      setAvaliacoesLoading(false);
    }
  };

  const fetchVisitasResumo = async (tokenOverride?: string) => {
    const token = tokenOverride ?? adminToken;
    if (!token) return;
    setVisitasLoading(true);
    try {
      const res = await fetch('/api/visitas/resumo', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { resumo: VisitasResumo };
      if (data.resumo) setVisitasResumo(data.resumo);
    } catch {
      // Ignore transient error
    } finally {
      setVisitasLoading(false);
    }
  };

  const fetchCmImages = async () => {
    try {
      const res = await fetch('/api/cm-imagens');
      if (!res.ok) return;
      const data = (await res.json()) as { cmImages?: Record<string, string> };
      if (data.cmImages) setCmImages(data.cmImages);
    } catch {
      // Keep current map
    }
  };

  useEffect(() => {
    void fetchAuthStatus();
  }, [adminToken]);

  useEffect(() => {
    if (status?.authenticated && adminToken) {
      void fetchAllSigns();
      void fetchBannerConfig();
      void fetchCmImages();
      void fetchAllReviews(adminToken);
      void fetchVisitasResumo(adminToken);
    }
  }, [status?.authenticated, adminToken]);

  useEffect(() => {
    if (initialEditSign) {
      populateFormForEdit(initialEditSign);
      onClearInitialEdit();
    }
  }, [initialEditSign]);

  const populateFormForEdit = (sinal: Sinal) => {
    setEditingId(sinal.id);
    setNome(sinal.nome);
    if (DEFAULT_CATEGORIES.includes(sinal.categoria)) {
      setCategoria(sinal.categoria);
      setCustomCategoria('');
    } else {
      setCategoria('__custom__');
      setCustomCategoria(sinal.categoria);
    }
    setDescricao(sinal.descricao);
    setConfiguracaoMao(sinal.configuracao_mao || '');
    setImagemCm(sinal.imagem_cm || null);
    setPontoArticulacao(sinal.ponto_articulacao || '');
    setMovimento(sinal.movimento || '');
    setVideoArquivo(sinal.video_arquivo);
    setVideoUrl(sinal.video_url || '');
    setVideoMode(sinal.video_url && !sinal.video_arquivo ? 'url' : 'upload');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setEditingId(null);
    setNome('');
    setCategoria('Educação');
    setCustomCategoria('');
    setDescricao('');
    setConfiguracaoMao('');
    setImagemCm(null);
    setPontoArticulacao('');
    setMovimento('');
    setVideoArquivo(null);
    setVideoUrl('');
    setVideoMode('upload');
  };

  const handleBootstrap = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passwordInput.length < 6) {
      setAuthError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('As senhas digitadas não conferem.');
      return;
    }

    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Erro ao configurar senha administrativa.');
        return;
      }
      setPasswordInput('');
      setConfirmPasswordInput('');
      onSetAdminToken(data.token);
    } catch {
      setAuthError('Falha de conexão com o servidor.');
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Senha incorreta.');
        return;
      }
      setPasswordInput('');
      onSetAdminToken(data.token);
    } catch {
      setAuthError('Falha de conexão ao autenticar.');
    }
  };

  const handleVideoFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;

    setFeedback(null);
    setUploadingVideo(true);
    try {
      const formData = new FormData();
      formData.append('video', file);

      const res = await fetch('/api/upload-video', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: formData,
      });
      const data = (await res.json()) as { video_arquivo?: string; error?: string };
      if (!res.ok || !data.video_arquivo) {
        setFeedback({ type: 'error', message: data.error || 'Falha no envio do arquivo MP4.' });
        return;
      }
      setVideoArquivo(data.video_arquivo);
      if (editingId) {
        const saveRes = await fetch(`/api/sinais/${editingId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ video_arquivo: data.video_arquivo }),
        });
        if (saveRes.ok) {
          setFeedback({ type: 'success', message: 'Vídeo MP4 salvo no sinal e exibido no site!' });
          await fetchAllSigns();
          onDataChanged();
        } else {
          setFeedback({ type: 'success', message: 'Vídeo MP4 carregado. Clique em "Salvar Alterações" para gravar.' });
        }
      } else {
        setFeedback({ type: 'success', message: 'Vídeo MP4 carregado! Clique em "Cadastrar Sinal" abaixo para salvar.' });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Erro ao enviar o vídeo MP4 para o servidor.' });
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  const handleSaveSign = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;

    const finalCategory = categoria === '__custom__' ? customCategoria.trim() : categoria;
    if (!nome.trim() || !descricao.trim() || !finalCategory) {
      setFeedback({ type: 'error', message: 'Preencha nome do sinal, descrição e categoria.' });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const payload = {
      nome: nome.trim(),
      categoria: finalCategory,
      descricao: descricao.trim(),
      configuracao_mao: configuracaoMao.trim() || null,
      imagem_cm: imagemCm,
      ponto_articulacao: pontoArticulacao.trim() || null,
      movimento: movimento.trim() || null,
      video_arquivo: videoArquivo,
      video_url: videoUrl.trim() || null,
    };

    try {
      const endpoint = editingId ? `/api/sinais/${editingId}` : '/api/sinais';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { sinal?: Sinal; error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao salvar sinal.' });
        return;
      }

      setFeedback({
        type: 'success',
        message: editingId
          ? `Sinal "${data.sinal?.nome}" atualizado no SQLite.`
          : `Sinal "${data.sinal?.nome}" cadastrado com sucesso.`,
      });
      resetForm();
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Erro de comunicação ao salvar o sinal.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSign = async (id: number) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/sinais/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: 'Não foi possível excluir o registro.' });
        return;
      }
      setDeleteConfirmId(null);
      if (editingId === id) resetForm();
      setFeedback({ type: 'success', message: 'Sinal removido do banco de dados.' });
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Erro ao excluir sinal.' });
    }
  };

  const handleClearAllSigns = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/sinais', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: 'Não foi possível limpar o acervo.' });
        return;
      }
      setConfirmClearAll(false);
      resetForm();
      setFeedback({
        type: 'success',
        message: 'Todos os sinais foram removidos. O dicionário agora exibirá apenas os sinais cadastrados por você.',
      });
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Erro de comunicação ao limpar os sinais.' });
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/avaliacoes/${reviewId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: 'Não foi possível excluir a avaliação.' });
        return;
      }
      setAvaliacoes((prev) => prev.filter((item) => item.id !== reviewId));
      setFeedback({ type: 'success', message: 'Avaliação removida.' });
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Erro ao remover avaliação.' });
    }
  };

  const handleClearVisitas = async () => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/visitas', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        setFeedback({ type: 'error', message: 'Não foi possível zerar os acessos.' });
        return;
      }
      setConfirmClearVisitas(false);
      setFeedback({ type: 'success', message: 'Estatísticas de acesso zeradas.' });
      await fetchVisitasResumo();
    } catch {
      setFeedback({ type: 'error', message: 'Erro de comunicação ao zerar acessos.' });
    }
  };

  const handleExportVisitasCsv = () => {
    if (!visitasResumo || visitasResumo.pessoas.length === 0) return;

    const escapeCsv = (val: string | number): string => {
      const str = String(val ?? '').replace(/\r?\n/g, ' ');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const formatPtDate = (iso: string): string => {
      const d = new Date(iso.includes('Z') ? iso : `${iso}Z`);
      return Number.isNaN(d.getTime())
        ? iso
        : d.toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });
    };

    const headers = [
      'Visitante',
      'Localidade',
      'Estado',
      'Total de Entradas',
      'Dispositivo',
      'Sistema',
      'Navegador',
      'Idioma',
      'Canal',
      'Primeiro Acesso',
      'Último Acesso',
    ];

    const rows = visitasResumo.pessoas.map((p) =>
      [
        p.visitor_id,
        p.cidade || 'Não informada',
        p.estado,
        p.total_entradas,
        p.dispositivo,
        p.sistema,
        p.navegador,
        p.idioma,
        p.modo_acesso,
        formatPtDate(p.primeiro_acesso),
        formatPtDate(p.ultimo_acesso),
      ]
        .map(escapeCsv)
        .join(';'),
    );

    const csvContent = `\uFEFF${[headers.map(escapeCsv).join(';'), ...rows].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pessoas-localidade-rn-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBannerVideoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setUploadingBannerVideo(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('video', file);
      const res = await fetch('/api/upload-video', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: formData,
      });
      const data = (await res.json()) as { video_arquivo?: string; error?: string };
      if (!res.ok || !data.video_arquivo) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao enviar vídeo MP4.' });
        return;
      }
      setBannerForm((prev) => ({
        ...prev,
        presenter_video: data.video_arquivo!,
        presenter_video_url: null,
        show_presenter: true,
      }));
      setFeedback({ type: 'success', message: 'Vídeo MP4 carregado. Clique em "Salvar Vídeo" para aplicar no banner.' });
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao enviar vídeo para o servidor.' });
    } finally {
      setUploadingBannerVideo(false);
      e.target.value = '';
    }
  };

  const handleLogoImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setUploadingLogo(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('/api/upload-image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: formData,
      });
      const data = (await res.json()) as { image_path?: string; error?: string };
      if (!res.ok || !data.image_path) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao enviar logotipo.' });
        return;
      }
      setBannerForm((prev) => ({
        ...prev,
        site_logo: data.image_path!,
        show_logo: true,
      }));
      setFeedback({ type: 'success', message: 'Logotipo carregado. Clique em "Salvar Logotipo" para aplicar.' });
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao enviar logotipo para o servidor.' });
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const saveBannerChanges = async (nextConfig: BannerConfig, customSuccessMessage?: string) => {
    if (!adminToken) return;
    setSavingBanner(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/banner', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(nextConfig),
      });
      const data = (await res.json()) as { banner?: BannerConfig; error?: string };
      if (!res.ok || !data.banner) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao atualizar banner.' });
        return;
      }
      setBannerForm(data.banner);
      onDataChanged();
      setFeedback({
        type: 'success',
        message: customSuccessMessage || 'Configurações do banner inicial atualizadas.',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Erro de comunicação ao salvar o banner.' });
    } finally {
      setSavingBanner(false);
    }
  };

  const filteredSigns = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    if (!q) return sinais;
    return sinais.filter(
      (s) =>
        s.nome.toLowerCase().includes(q) ||
        s.categoria.toLowerCase().includes(q) ||
        s.letra_inicial.toLowerCase().includes(q),
    );
  }, [sinais, tableFilter]);

  const withVideoCount = useMemo(
    () => sinais.filter((s) => Boolean(s.video_arquivo || s.video_url)).length,
    [sinais],
  );

  const adminCmCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of sinais) {
      const cms = extractConfiguracoesMao(s.configuracao_mao);
      for (const cm of cms) {
        counts[cm] = (counts[cm] || 0) + 1;
      }
    }
    return counts;
  }, [sinais]);

  const noCmCount = useMemo(
    () => sinais.filter((s) => !s.configuracao_mao || s.configuracao_mao.trim() === '').length,
    [sinais],
  );

  const filteredAdminCmSigns = useMemo(() => {
    if (!selectedAdminCM) return sinais;
    if (selectedAdminCM === '__SEM_CM__') {
      return sinais.filter((s) => !s.configuracao_mao || s.configuracao_mao.trim() === '');
    }
    const targetImg = cmImages[selectedAdminCM];
    return sinais.filter(
      (s) =>
        extractConfiguracoesMao(s.configuracao_mao).includes(selectedAdminCM) ||
        Boolean(targetImg && s.imagem_cm === targetImg),
    );
  }, [sinais, selectedAdminCM, cmImages]);

  const handleQuickSaveCm = async (sinal: Sinal) => {
    if (!adminToken) return;
    const nextCm = (cmDrafts[sinal.id] ?? sinal.configuracao_mao ?? '').trim();
    setSavingCmId(sinal.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/sinais/${sinal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          configuracao_mao: nextCm || null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao atualizar configuração de mão.' });
        return;
      }
      setFeedback({ type: 'success', message: `Configuração de Mão (CM) de "${sinal.nome}" atualizada.` });
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Falha de comunicação ao salvar a CM.' });
    } finally {
      setSavingCmId(null);
    }
  };

  const handleSignCmImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setUploadingSignCmImage(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('/api/upload-image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: formData,
      });
      const data = (await res.json()) as { image_path?: string; error?: string };
      if (!res.ok || !data.image_path) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao enviar imagem de CM.' });
        return;
      }
      setImagemCm(data.image_path);
      if (editingId) {
        const saveRes = await fetch(`/api/sinais/${editingId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ imagem_cm: data.image_path }),
        });
        if (saveRes.ok) {
          setFeedback({ type: 'success', message: 'Imagem da CM salva no sinal e exibida no vídeo!' });
          await fetchAllSigns();
          onDataChanged();
        } else {
          setFeedback({ type: 'success', message: 'Imagem da CM carregada. Clique em "Salvar Alterações" para gravar.' });
        }
      } else {
        setFeedback({
          type: 'success',
          message: 'Imagem da CM carregada! Preencha os dados e clique em "Cadastrar Sinal" para salvar.',
        });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao enviar imagem de CM para o servidor.' });
    } finally {
      setUploadingSignCmImage(false);
      e.target.value = '';
    }
  };

  const handleSignCmImageRemove = async () => {
    setImagemCm(null);
    if (!editingId || !adminToken) return;
    setUploadingSignCmImage(true);
    setFeedback(null);
    try {
      const saveRes = await fetch(`/api/sinais/${editingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ imagem_cm: null }),
      });
      if (saveRes.ok) {
        setFeedback({ type: 'success', message: 'Imagem da CM removida do sinal.' });
        await fetchAllSigns();
        onDataChanged();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao remover imagem da CM.' });
    } finally {
      setUploadingSignCmImage(false);
    }
  };

  const handleRowVideoUpload = async (sinal: Sinal, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setSavingCmId(sinal.id);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('video', file);
      const uploadRes = await fetch('/api/upload-video', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: formData,
      });
      const uploadData = (await uploadRes.json()) as { video_arquivo?: string; error?: string };
      if (!uploadRes.ok || !uploadData.video_arquivo) {
        setFeedback({ type: 'error', message: uploadData.error || 'Erro ao enviar vídeo MP4.' });
        return;
      }

      const saveRes = await fetch(`/api/sinais/${sinal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ video_arquivo: uploadData.video_arquivo }),
      });
      if (!saveRes.ok) {
        setFeedback({ type: 'error', message: 'Erro ao vincular vídeo ao sinal.' });
        return;
      }
      if (editingId === sinal.id) {
        setVideoArquivo(uploadData.video_arquivo);
      }
      setFeedback({ type: 'success', message: `Vídeo MP4 de "${sinal.nome}" salvo com sucesso!` });
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao enviar vídeo MP4.' });
    } finally {
      setSavingCmId(null);
      e.target.value = '';
    }
  };

  const handleRowCmImageUpload = async (sinal: Sinal, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken) return;
    setSavingCmId(sinal.id);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const uploadRes = await fetch('/api/upload-image', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: formData,
      });
      const uploadData = (await uploadRes.json()) as { image_path?: string; error?: string };
      if (!uploadRes.ok || !uploadData.image_path) {
        setFeedback({ type: 'error', message: uploadData.error || 'Erro ao enviar imagem de CM.' });
        return;
      }

      const saveRes = await fetch(`/api/sinais/${sinal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ imagem_cm: uploadData.image_path }),
      });
      if (!saveRes.ok) {
        setFeedback({ type: 'error', message: 'Erro ao vincular imagem de CM ao sinal.' });
        return;
      }
      setFeedback({ type: 'success', message: `Imagem da CM de "${sinal.nome}" salva com sucesso!` });
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao enviar imagem de CM.' });
    } finally {
      setSavingCmId(null);
      e.target.value = '';
    }
  };

  const handleRowCmImageRemove = async (sinal: Sinal) => {
    if (!adminToken) return;
    setSavingCmId(sinal.id);
    setFeedback(null);
    try {
      const saveRes = await fetch(`/api/sinais/${sinal.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ imagem_cm: null }),
      });
      if (!saveRes.ok) {
        setFeedback({ type: 'error', message: 'Erro ao remover imagem de CM do sinal.' });
        return;
      }
      setFeedback({ type: 'success', message: `Imagem específica da CM de "${sinal.nome}" removida.` });
      await fetchAllSigns();
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao remover imagem de CM.' });
    } finally {
      setSavingCmId(null);
    }
  };

  const allHandshapes = useMemo(
    () =>
      Array.from(
        new Set([
          ...EXTRA_HANDSHAPES,
          ...Object.keys(cmImages).filter((k) => !ALPHABET.includes(k)),
          ...addedHandshapes,
        ]),
      ),
    [cmImages, addedHandshapes],
  );

  const normalizeText = (value: string): string =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[_-]+/g, ' ')
      .trim();

  const detectCmKeyFromFilename = (filename: string): string | null => {
    const base = normalizeText(filename.replace(/\.[^.]+$/, ''));

    for (const shape of allHandshapes) {
      const normalizedShape = normalizeText(shape);
      if (normalizedShape && base.includes(normalizedShape)) {
        return shape;
      }
    }

    const exact = base.match(/^(?:CM|LETRA|LIBRAS|MAO)?\s*([A-Z])(?:\s*\(\d+\)|\s+\d+)?$/);
    if (exact && ALPHABET.includes(exact[1])) return exact[1];

    const token = base.match(/(?:^|\s)(?:CM\s+|LETRA\s+)?([A-Z])(?:\s|$)/);
    if (token && ALPHABET.includes(token[1])) return token[1];

    return null;
  };

  const assignCmPhotoUrl = async (cmKey: string, imagePath: string): Promise<Record<string, string> | null> => {
    if (!adminToken || !cmKey) return null;
    const saveRes = await fetch(`/api/cm-imagens/${encodeURIComponent(cmKey)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ imagem_path: imagePath }),
    });
    const saveData = (await saveRes.json()) as { cmImages?: Record<string, string>; error?: string };
    if (!saveRes.ok || !saveData.cmImages) {
      throw new Error(saveData.error || 'Erro ao vincular foto à CM.');
    }
    return saveData.cmImages;
  };

  const uploadAndAssignCmPhoto = async (
    cmKey: string,
    file: File,
  ): Promise<Record<string, string> | null> => {
    if (!adminToken || !cmKey) return null;
    const formData = new FormData();
    formData.append('image', file);
    const uploadRes = await fetch('/api/upload-image', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formData,
    });
    const uploadData = (await uploadRes.json()) as { image_path?: string; error?: string };
    if (!uploadRes.ok || !uploadData.image_path) {
      throw new Error(uploadData.error || 'Erro ao enviar foto da CM.');
    }

    return assignCmPhotoUrl(cmKey, uploadData.image_path);
  };

  const handleDirectCmFile = async (cmKey: string, file: File) => {
    if (!file || !adminToken || !cmKey) return;
    setUploadingGlobalCmImage(true);
    setCmImageTargetKey(cmKey);
    setFeedback(null);
    try {
      const updatedMap = await uploadAndAssignCmPhoto(cmKey, file);
      if (updatedMap) {
        setCmImages(updatedMap);
        setFeedback({ type: 'success', message: `Foto da CM "${cmKey}" salva e exibida no site!` });
        onDataChanged();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha ao salvar foto da CM.',
      });
    } finally {
      setUploadingGlobalCmImage(false);
    }
  };

  const handleCmKeyImageUpload = async (cmKey: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleDirectCmFile(cmKey, file);
  };

  const handleSaveCmUrl = async (e: FormEvent) => {
    e.preventDefault();
    const rawUrl = cmUrlInput.trim();
    if (!rawUrl || !adminToken || !cmImageTargetKey) return;
    setUploadingGlobalCmImage(true);
    setFeedback(null);
    try {
      const updatedMap = await assignCmPhotoUrl(cmImageTargetKey, rawUrl);
      if (updatedMap) {
        setCmImages(updatedMap);
        setCmUrlInput('');
        setFeedback({ type: 'success', message: `Foto da CM "${cmImageTargetKey}" salva via URL!` });
        onDataChanged();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'URL inválida para foto da CM.',
      });
    } finally {
      setUploadingGlobalCmImage(false);
    }
  };

  const handleAddCustomHandshape = (e: FormEvent) => {
    e.preventDefault();
    const clean = newHandshapeInput.trim().slice(0, 30);
    if (!clean) return;
    if (!/^[a-zA-Z0-9À-ÿ _-]+$/.test(clean)) {
      setFeedback({ type: 'error', message: 'Use apenas letras, números e espaços para o nome da forma de mão.' });
      return;
    }
    setAddedHandshapes((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCmImageTargetKey(clean);
    setNewHandshapeInput('');
  };

  const handleBatchCmPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !adminToken) return;
    setUploadingGlobalCmImage(true);
    setFeedback(null);

    let savedCount = 0;
    const unmatched: string[] = [];
    let latestMap: Record<string, string> | null = null;

    try {
      for (const file of files) {
        const key = detectCmKeyFromFilename(file.name);
        if (!key) {
          unmatched.push(file.name);
          continue;
        }
        latestMap = await uploadAndAssignCmPhoto(key, file);
        savedCount += 1;
      }

      if (latestMap) {
        setCmImages(latestMap);
        onDataChanged();
      }

      if (savedCount > 0 && unmatched.length === 0) {
        setFeedback({
          type: 'success',
          message: `${savedCount} ${savedCount === 1 ? 'foto salva' : 'fotos salvas'} nas letras/formas de mão e exibidas no site!`,
        });
      } else if (savedCount > 0 && unmatched.length > 0) {
        setFeedback({
          type: 'success',
          message: `${savedCount} fotos salvas. Arquivos não identificados pelo nome (${unmatched.slice(0, 3).join(', ')}): clique direto na letra desejada para enviar.`,
        });
      } else {
        setFeedback({
          type: 'error',
          message:
            'Nomeie os arquivos com a letra (ex.: A.jpg, B.png, aberta.png) ou clique diretamente no quadrado da letra abaixo para enviar a foto.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Falha no envio em lote das fotos.',
      });
    } finally {
      setUploadingGlobalCmImage(false);
      e.target.value = '';
    }
  };

  const handleGlobalCmImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    await handleCmKeyImageUpload(cmImageTargetKey, e);
  };

  const handleSelectExistingCmPhotoForSign = async (imgPath: string) => {
    setImagemCm(imgPath);
    if (!editingId || !adminToken) {
      setFeedback({
        type: 'success',
        message: 'Foto de CM selecionada para este sinal. Clique em "Cadastrar Sinal" para salvar.',
      });
      return;
    }
    setUploadingSignCmImage(true);
    setFeedback(null);
    try {
      const saveRes = await fetch(`/api/sinais/${editingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ imagem_cm: imgPath }),
      });
      if (saveRes.ok) {
        setFeedback({ type: 'success', message: 'Foto da CM aplicada ao sinal e exibida no vídeo!' });
        await fetchAllSigns();
        onDataChanged();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao vincular foto da CM ao sinal.' });
    } finally {
      setUploadingSignCmImage(false);
    }
  };

  const handleDeleteGlobalCmImage = async (cmKey: string) => {
    if (!adminToken) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/cm-imagens/${encodeURIComponent(cmKey)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = (await res.json()) as { cmImages?: Record<string, string>; error?: string };
      if (!res.ok || !data.cmImages) {
        setFeedback({ type: 'error', message: data.error || 'Erro ao remover imagem da CM.' });
        return;
      }
      setCmImages(data.cmImages);
      setFeedback({ type: 'success', message: `Imagem da CM "${cmKey}" removida.` });
      onDataChanged();
    } catch {
      setFeedback({ type: 'error', message: 'Falha ao remover imagem da CM.' });
    }
  };

  // Loading state
  if (authLoading) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center text-slate-600 text-sm">
        Verificando credenciais administrativas...
      </div>
    );
  }

  // First-Run Setup or Login Gate
  if (!status?.authenticated || !adminToken) {
    const needsSetup = status && !status.configured;

    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-[#003366] text-white px-6 py-4 flex items-center gap-3">
            {needsSetup ? (
              <KeyRound className="w-5 h-5 text-[#FACC15]" aria-hidden="true" />
            ) : (
              <Lock className="w-5 h-5 text-[#FACC15]" aria-hidden="true" />
            )}
            <div>
              <h1 className="font-display font-bold text-lg">
                {needsSetup ? 'Configurar Acesso Administrativo' : 'Painel Administrativo UFRN'}
              </h1>
              <p className="text-xs text-blue-100">
                {needsSetup
                  ? 'Primeiro acesso: defina a senha de gestão do dicionário'
                  : 'Autenticação necessária para gerenciar sinais e vídeos'}
              </p>
            </div>
          </div>

          <form
            onSubmit={needsSetup ? handleBootstrap : handleLogin}
            className="p-6 space-y-4"
          >
            {authError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-sm font-semibold text-slate-800">
                {needsSetup ? 'Nova senha administrativa' : 'Senha administrativa'}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={needsSetup ? 6 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={needsSetup ? 'Mínimo de 6 caracteres' : 'Digite a senha de administrador'}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
              />
            </div>

            {needsSetup && (
              <div className="space-y-1.5">
                <label htmlFor="admin-password-confirm" className="block text-sm font-semibold text-slate-800">
                  Confirmar senha
                </label>
                <input
                  id="admin-password-confirm"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="Repita a senha definida acima"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-lg bg-[#0056B3] text-white font-display font-bold text-sm hover:bg-[#004494] transition-colors cursor-pointer"
            >
              {needsSetup ? 'Salvar senha e entrar' : 'Entrar no Painel'}
            </button>

            {onBackToSite && (
              <button
                type="button"
                onClick={onBackToSite}
                className="w-full h-10 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Voltar para o site</span>
              </button>
            )}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Admin Header */}
      <div className="bg-[#003366] text-white rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-6 h-6 text-[#FACC15]" aria-hidden="true" />
          <div>
            <h1 className="font-display font-bold text-xl">
              Painel Administrativo — Dicionário de Libras
            </h1>
            <p className="text-xs sm:text-sm text-blue-100">
              Cadastre sinais, envie arquivos MP4 e gerencie registros no banco SQLite
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden sm:flex items-center gap-5 text-sm font-mono-tabular pr-3 border-r border-white/20">
            <span>{sinais.length} sinais</span>
            <span>{withVideoCount} com vídeo</span>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadAllArchive()}
            disabled={downloadingArchive}
            title="Baixar todos os sinais, fotos (A–Z / CM), vídeos e banco de dados em ZIP"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FACC15] text-[#003366] hover:bg-yellow-300 disabled:opacity-60 text-sm font-bold transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{downloadingArchive ? 'Gerando ZIP...' : 'Baixar Tudo (Arquivar)'}</span>
          </button>
          {onBackToSite && (
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Ver Site</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onSetAdminToken(null)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sair</span>
          </button>
        </div>
      </div>

      {/* Admin Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 bg-white border border-slate-200 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setAdminTab('sinais')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            adminTab === 'sinais'
              ? 'bg-[#0056B3] text-white'
              : 'text-slate-600 hover:text-[#003366] hover:bg-slate-50'
          }`}
        >
          Sinais do Dicionário ({sinais.length})
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('cm')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
            adminTab === 'cm'
              ? 'bg-[#0056B3] text-white'
              : 'text-slate-600 hover:text-[#003366] hover:bg-slate-50'
          }`}
        >
          <Hand className="w-4 h-4" aria-hidden="true" />
          <span>Configuração de Mão (CM)</span>
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('banner')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            adminTab === 'banner'
              ? 'bg-[#0056B3] text-white'
              : 'text-slate-600 hover:text-[#003366] hover:bg-slate-50'
          }`}
        >
          Banner e Logotipo
        </button>
        <button
          type="button"
          onClick={() => {
            setAdminTab('avaliacoes');
            void fetchAllReviews();
          }}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            adminTab === 'avaliacoes'
              ? 'bg-[#0056B3] text-white'
              : 'text-slate-600 hover:text-[#003366] hover:bg-slate-50'
          }`}
        >
          Avaliações Recebidas ({avaliacoes.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setAdminTab('visitas');
            void fetchVisitasResumo();
          }}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            adminTab === 'visitas'
              ? 'bg-[#0056B3] text-white'
              : 'text-slate-600 hover:text-[#003366] hover:bg-slate-50'
          }`}
        >
          Acessos e Pessoas ({visitasResumo?.total_acessos ?? 0})
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 text-sm ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium">{feedback.message}</span>
            {zipDownloadInfo && feedback.type === 'success' && (
              <a
                href={zipDownloadInfo.url}
                download={zipDownloadInfo.name}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#003366] text-white text-xs font-bold hover:bg-[#0056B3] transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Baixar {zipDownloadInfo.name}</span>
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="p-1 hover:opacity-70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {adminTab === 'visitas' && (
        <div className="space-y-6">
          {/* Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-[#003366] flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#0056B3]" aria-hidden="true" />
                <span>Acessos, Pessoas e Localidade (RN)</span>
              </h2>
              <p className="text-xs text-slate-600">
                Contagem real de entradas no site e no aplicativo instalado (PWA) registrada no banco SQLite
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void fetchVisitasResumo()}
                disabled={visitasLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${visitasLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Atualizar</span>
              </button>

              {(visitasResumo?.pessoas?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={handleExportVisitasCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#0056B3]/30 bg-blue-50 text-[#003366] text-xs font-semibold hover:bg-blue-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exportar CSV</span>
                </button>
              )}

              {(visitasResumo?.total_acessos ?? 0) > 0 && (
                confirmClearVisitas ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearVisitas}
                      className="px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                    >
                      Confirmar zerar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearVisitas(false)}
                      className="px-3 py-2 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearVisitas(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Zerar estatísticas</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Total de Entradas no Site</span>
                <Globe className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
              </div>
              <p className="font-display font-extrabold text-3xl text-[#003366] font-mono-tabular">
                {visitasResumo?.total_acessos ?? 0}
              </p>
              <p className="text-xs text-slate-500">
                {visitasResumo?.acessos_app ?? 0} pelo App (PWA)
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Pessoas Únicas</span>
                <Users className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
              </div>
              <p className="font-display font-extrabold text-3xl text-[#003366] font-mono-tabular">
                {visitasResumo?.pessoas_unicas ?? 0}
              </p>
              <p className="text-xs text-slate-500">
                Visitantes distintos identificados
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Acessos no RN</span>
                <MapPin className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
              </div>
              <p className="font-display font-extrabold text-3xl text-[#003366] font-mono-tabular">
                {visitasResumo?.acessos_rn ?? 0}
              </p>
              <p className="text-xs text-slate-500">
                {visitasResumo?.pessoas_rn ?? 0} {(visitasResumo?.pessoas_rn ?? 0) === 1 ? 'pessoa' : 'pessoas'} no RN
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Entradas Hoje</span>
                <BarChart3 className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
              </div>
              <p className="font-display font-extrabold text-3xl text-[#003366] font-mono-tabular">
                {visitasResumo?.acessos_hoje ?? 0}
              </p>
              <p className="text-xs text-slate-500">
                Acessos registrados na data de hoje
              </p>
            </div>
          </div>

          {/* Breakdown Row: Region (RN / States) & Device */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200">
                <h3 className="font-display font-bold text-sm text-[#003366]">
                  Entradas por Região / Estado (RN e demais)
                </h3>
              </div>
              {!visitasResumo || visitasResumo.por_estado.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Nenhum acesso registrado ainda.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-bold text-slate-600">
                      <th className="py-2.5 px-4">Estado / Região</th>
                      <th className="py-2.5 px-4 text-right">Pessoas</th>
                      <th className="py-2.5 px-4 text-right">Entradas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visitasResumo.por_estado.map((row) => (
                      <tr key={row.estado}>
                        <td className="py-2.5 px-4 font-semibold text-[#003366]">{row.estado}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-600">
                          {row.pessoas}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-slate-800">
                          {row.acessos}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200">
                <h3 className="font-display font-bold text-sm text-[#003366]">
                  Dispositivos dos Visitantes
                </h3>
              </div>
              {!visitasResumo || visitasResumo.por_dispositivo.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Nenhum dado de dispositivo registrado ainda.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-bold text-slate-600">
                      <th className="py-2.5 px-4">Dispositivo</th>
                      <th className="py-2.5 px-4 text-right">Entradas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visitasResumo.por_dispositivo.map((row) => (
                      <tr key={row.dispositivo}>
                        <td className="py-2.5 px-4 font-semibold text-[#003366]">{row.dispositivo}</td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular font-bold text-slate-800">
                          {row.acessos}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          {/* Unique People & Detailed Information Table */}
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-[#003366]">
                  Pessoas Identificadas e Informações ({visitasResumo?.pessoas?.length ?? 0})
                </h3>
                <p className="text-xs text-slate-500">
                  Resumo individual por visitante com localidade (RN e demais estados), entradas, sistema e navegador
                </p>
              </div>
            </div>
            {!visitasResumo || visitasResumo.pessoas.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhuma pessoa registrada até o momento.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-bold text-slate-600">
                      <th className="py-2.5 px-4">Visitante</th>
                      <th className="py-2.5 px-4">Localidade (RN / Estado)</th>
                      <th className="py-2.5 px-4 text-right">Entradas</th>
                      <th className="py-2.5 px-4">Sistema e Navegador</th>
                      <th className="py-2.5 px-4">Idioma</th>
                      <th className="py-2.5 px-4">Canal</th>
                      <th className="py-2.5 px-4">Último Acesso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visitasResumo.pessoas.map((p) => {
                      const lastObj = new Date(p.ultimo_acesso.includes('Z') ? p.ultimo_acesso : `${p.ultimo_acesso}Z`);
                      const formattedLast = Number.isNaN(lastObj.getTime())
                        ? p.ultimo_acesso
                        : lastObj.toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                      const isRn = p.estado.includes('RN');
                      return (
                        <tr key={p.visitor_id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono-tabular text-xs font-semibold text-slate-700">
                            {p.visitor_id}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            <span className={`font-semibold ${isRn ? 'text-[#0056B3]' : 'text-[#003366]'}`}>
                              {p.cidade ? `${p.cidade} (${p.estado})` : p.estado}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular text-xs font-bold text-slate-800">
                            {p.total_entradas}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-700">
                            {p.dispositivo} · {p.sistema} · {p.navegador}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono-tabular text-slate-600">
                            {p.idioma}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-700">{p.modo_acesso}</td>
                          <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600">
                            {formattedLast}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Recent Site Entries Table */}
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#003366]">
                Últimas Entradas no Site
              </h3>
            </div>
            {!visitasResumo || visitasResumo.recentes.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhuma entrada registrada até o momento.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/50 text-xs font-bold text-slate-600">
                      <th className="py-2.5 px-4">Data / Hora</th>
                      <th className="py-2.5 px-4">Visitante</th>
                      <th className="py-2.5 px-4">Região / Estado</th>
                      <th className="py-2.5 px-4">Canal</th>
                      <th className="py-2.5 px-4">Sistema / Navegador</th>
                      <th className="py-2.5 px-4">Idioma</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visitasResumo.recentes.map((v) => {
                      const dateObj = new Date(v.data_acesso.includes('Z') ? v.data_acesso : `${v.data_acesso}Z`);
                      const formatted = Number.isNaN(dateObj.getTime())
                        ? v.data_acesso
                        : dateObj.toLocaleString('pt-BR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          });
                      return (
                        <tr key={v.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600">
                            {formatted}
                          </td>
                          <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-700">
                            {v.visitor_id}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-semibold text-[#003366]">
                            {v.cidade ? `${v.cidade} (${v.estado})` : v.estado}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-700">{v.modo_acesso}</td>
                          <td className="py-2.5 px-4 text-xs text-slate-600">
                            {v.dispositivo} · {v.sistema} · {v.navegador}
                          </td>
                          <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600">
                            {v.idioma}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {adminTab === 'avaliacoes' && (
        <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display font-bold text-base text-[#003366] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
              <span>Notas e Avaliações Recebidas ({avaliacoes.length})</span>
            </h2>
          </div>

          {avaliacoesLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Carregando avaliações recebidas...
            </div>
          ) : avaliacoes.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 space-y-1">
              <p className="font-semibold text-slate-700">Nenhuma avaliação recebida ainda.</p>
              <p>Quando os visitantes avaliarem um sinal com nota e comentário, eles aparecerão aqui.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {avaliacoes.map((item) => {
                const formattedDate = (() => {
                  const d = new Date(item.data_avaliacao);
                  return Number.isNaN(d.getTime())
                    ? item.data_avaliacao
                    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
                })();
                return (
                  <div key={item.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-display font-bold text-sm text-[#003366]">
                          {item.sinal_nome || `Sinal #${item.sinal_id}`}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-sm font-medium text-slate-700">{item.autor}</span>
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
                        <span className="text-xs text-slate-400 font-mono-tabular">{formattedDate}</span>
                      </div>
                      {item.comentario && (
                        <p className="text-sm text-slate-700 leading-relaxed">{item.comentario}</p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteReview(item.id)}
                      aria-label="Excluir avaliação"
                      title="Excluir avaliação"
                      className="self-start p-2 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {adminTab === 'cm' && (
        <div className="space-y-6">
          {/* Top Section: Direct A-Z Alphabet & Handshapes Photo Upload */}
          <section
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.items || []);
              const imgItem = items.find((item) => item.type.startsWith('image/'));
              const pastedFile = imgItem?.getAsFile();
              if (pastedFile && !uploadingGlobalCmImage) {
                e.preventDefault();
                void handleDirectCmFile(cmImageTargetKey, pastedFile);
              }
            }}
            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#003366] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Hand className="w-5 h-5 text-[#FACC15]" aria-hidden="true" />
                <div>
                  <h2 className="font-display font-bold text-base">
                    Colocar foto das letras do alfabeto em Libras (A–Z) e formas de mão
                  </h2>
                  <p className="text-xs text-blue-100">
                    Clique em qualquer letra ou forma de mão para enviar a foto, arraste a imagem, ou cole com Ctrl+V na letra selecionada ({cmImageTargetKey})
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-mono-tabular text-blue-100">
                  {[...ALPHABET, ...allHandshapes].filter((k) => Boolean(cmImages[k])).length}/
                  {ALPHABET.length + allHandshapes.length} fotos enviadas
                </span>
                <button
                  type="button"
                  onClick={() => setShowChartCropper((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  <Crop className="w-3.5 h-3.5 text-[#FACC15]" aria-hidden="true" />
                  <span>{showChartCropper ? 'Fechar recorte' : 'Recortar de 1 foto'}</span>
                </button>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FACC15] text-[#003366] text-xs font-bold hover:bg-yellow-300 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uploadingGlobalCmImage ? 'Enviando fotos...' : 'Enviar várias fotos (A–Z)'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    disabled={uploadingGlobalCmImage}
                    onChange={(e) => void handleBatchCmPhotoUpload(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="p-5 space-y-6">
              {showChartCropper && (
                <CmChartCropper
                  targetKey={cmImageTargetKey}
                  allKeys={[...ALPHABET, ...allHandshapes]}
                  cmImages={cmImages}
                  uploading={uploadingGlobalCmImage}
                  onSelectKey={setCmImageTargetKey}
                  onSaveCrop={handleDirectCmFile}
                  onClose={() => setShowChartCropper(false)}
                />
              )}

              {/* Group 1: Libras Alphabet A-Z */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#003366]">
                    Letras do Alfabeto em Libras (A – Z)
                  </h3>
                  <span className="text-[11px] font-mono-tabular text-slate-500">
                    {ALPHABET.filter((k) => Boolean(cmImages[k])).length}/26 letras com foto
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 xl:grid-cols-13 gap-2.5">
                  {ALPHABET.map((key) => {
                    const imgSrc = cmImages[key];
                    const isTarget = cmImageTargetKey === key;
                    return (
                      <div
                        key={key}
                        onClick={() => setCmImageTargetKey(key)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const file = e.dataTransfer.files?.[0];
                          if (file && !uploadingGlobalCmImage) {
                            void handleDirectCmFile(key, file);
                          }
                        }}
                        className={`relative rounded-lg border p-2 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          isTarget
                            ? 'border-[#0056B3] ring-2 ring-[#0056B3]/25 bg-[#EEF4FA]/60'
                            : imgSrc
                              ? 'border-[#0056B3]/30 bg-[#EEF4FA]/30'
                              : 'border-slate-200 bg-[#F8FAFC]'
                        }`}
                      >
                        <label
                          title={`Colocar ou trocar foto da letra ${key} em Libras`}
                          className="w-16 h-16 rounded-md border border-dashed border-slate-300 bg-white hover:border-[#0056B3] flex flex-col items-center justify-center overflow-hidden cursor-pointer transition-colors"
                        >
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={`Foto CM ${key}`}
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <>
                              <Upload className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
                              <span className="text-[9px] font-semibold text-slate-600 mt-0.5 text-center leading-tight px-1">
                                Colocar foto
                              </span>
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingGlobalCmImage}
                            onChange={(e) => void handleCmKeyImageUpload(key, e)}
                            className="sr-only"
                          />
                        </label>
                        <span className="text-xs font-display font-bold text-[#003366] text-center">
                          {key}
                        </span>
                        {imgSrc && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteGlobalCmImage(key);
                            }}
                            title={`Remover foto da CM ${key}`}
                            aria-label={`Remover foto da CM ${key}`}
                            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Group 2: Handshapes (Formas de Mão) */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#003366]">
                    Formas de Mão (CM)
                  </h3>
                  <form onSubmit={handleAddCustomHandshape} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={30}
                      value={newHandshapeInput}
                      onChange={(e) => setNewHandshapeInput(e.target.value)}
                      placeholder="Nova forma (ex.: Fechada, Em 5)"
                      aria-label="Adicionar nova forma de mão"
                      className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-md bg-slate-800 text-white text-xs font-semibold hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Adicionar forma</span>
                    </button>
                  </form>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                  {allHandshapes.map((key) => {
                    const imgSrc = cmImages[key];
                    const isTarget = cmImageTargetKey === key;
                    return (
                      <div
                        key={key}
                        onClick={() => setCmImageTargetKey(key)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const file = e.dataTransfer.files?.[0];
                          if (file && !uploadingGlobalCmImage) {
                            void handleDirectCmFile(key, file);
                          }
                        }}
                        className={`relative rounded-lg border p-2.5 flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                          isTarget
                            ? 'border-[#0056B3] ring-2 ring-[#0056B3]/25 bg-[#EEF4FA]/60'
                            : imgSrc
                              ? 'border-[#0056B3]/30 bg-[#EEF4FA]/30'
                              : 'border-slate-200 bg-[#F8FAFC]'
                        }`}
                      >
                        <label
                          title={`Colocar ou trocar foto da forma de mão ${key}`}
                          className="w-16 h-16 rounded-md border border-dashed border-slate-300 bg-white hover:border-[#0056B3] flex flex-col items-center justify-center overflow-hidden cursor-pointer transition-colors"
                        >
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={`Foto forma de mão ${key}`}
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <>
                              <Upload className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
                              <span className="text-[9px] font-semibold text-slate-600 mt-0.5 text-center leading-tight px-1">
                                Colocar foto
                              </span>
                            </>
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingGlobalCmImage}
                            onChange={(e) => void handleCmKeyImageUpload(key, e)}
                            className="sr-only"
                          />
                        </label>
                        <span className="text-xs font-display font-bold text-[#003366] text-center truncate w-full">
                          {key}
                        </span>
                        {imgSrc && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteGlobalCmImage(key);
                            }}
                            title={`Remover foto da CM ${key}`}
                            aria-label={`Remover foto da CM ${key}`}
                            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected CM Editor + URL Paste + Video Corner Preview */}
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-8 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="w-20 h-20 rounded-xl border-2 border-[#003366]/20 bg-white flex flex-col items-center justify-center overflow-hidden shrink-0">
                    {cmImages[cmImageTargetKey] ? (
                      <img
                        src={cmImages[cmImageTargetKey]}
                        alt={`Imagem da CM ${cmImageTargetKey}`}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <>
                        <Hand className="w-6 h-6 text-slate-300" aria-hidden="true" />
                        <span className="text-[10px] text-slate-400 font-semibold mt-0.5">Sem foto</span>
                      </>
                    )}
                  </div>

                  <div className="space-y-2.5 flex-1 w-full">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="global-cm-image-select" className="text-xs font-bold text-[#003366]">
                        Selecionado agora:
                      </label>
                      <select
                        id="global-cm-image-select"
                        value={cmImageTargetKey}
                        onChange={(e) => setCmImageTargetKey(e.target.value)}
                        className="h-8 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-bold text-[#003366] focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                      >
                        {ALPHABET.map((l) => (
                          <option key={l} value={l}>
                            Letra {l} {cmImages[l] ? '✓' : ''}
                          </option>
                        ))}
                        {allHandshapes.map((sh) => (
                          <option key={sh} value={sh}>
                            Forma: {sh} {cmImages[sh] ? '✓' : ''}
                          </option>
                        ))}
                      </select>

                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0056B3] text-white text-xs font-bold hover:bg-[#004494] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {uploadingGlobalCmImage
                            ? 'Enviando...'
                            : cmImages[cmImageTargetKey]
                              ? `Trocar foto (${cmImageTargetKey})`
                              : `Colocar foto (${cmImageTargetKey})`}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingGlobalCmImage}
                          onChange={handleGlobalCmImageUpload}
                          className="sr-only"
                        />
                      </label>

                      {cmImages[cmImageTargetKey] && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteGlobalCmImage(cmImageTargetKey)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Remover</span>
                        </button>
                      )}
                    </div>

                    <form onSubmit={handleSaveCmUrl} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="url"
                        value={cmUrlInput}
                        onChange={(e) => setCmUrlInput(e.target.value)}
                        placeholder={`Ou cole o link (https://...) da foto para "${cmImageTargetKey}"`}
                        aria-label={`Link da foto para ${cmImageTargetKey}`}
                        className="flex-1 h-9 px-3 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                      />
                      <button
                        type="submit"
                        disabled={uploadingGlobalCmImage || !cmUrlInput.trim()}
                        className="h-9 px-3 rounded-md border border-[#0056B3]/30 bg-white text-[#003366] text-xs font-bold hover:bg-[#EEF4FA] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        Salvar link
                      </button>
                    </form>
                  </div>
                </div>

                {/* Mini Video Stage Preview showing top-left CM placement */}
                <div className="lg:col-span-4">
                  <div className="bg-slate-950 aspect-video rounded-xl border border-slate-800 relative flex items-center justify-center overflow-hidden">
                    <label
                      title={`Clique para colocar foto na CM ${cmImageTargetKey}`}
                      className="absolute top-2.5 left-2.5 z-10 cursor-pointer group"
                    >
                      {cmImages[cmImageTargetKey] ? (
                        <div className="w-16 h-16 rounded-xl bg-white border-2 border-[#0056B3] shadow-md overflow-hidden flex flex-col">
                          <img
                            src={cmImages[cmImageTargetKey]}
                            alt={`Prévia CM ${cmImageTargetKey}`}
                            className="w-full h-full object-contain p-0.5"
                          />
                        </div>
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-[#0B3D70] group-hover:bg-[#0056B3] border border-blue-300/40 shadow-md flex flex-col items-center justify-center text-white transition-colors">
                          <span className="font-display font-extrabold text-sm leading-none">CM</span>
                          <span className="text-[9px] text-blue-100 mt-1">Colocar</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingGlobalCmImage}
                        onChange={handleGlobalCmImageUpload}
                        className="sr-only"
                      />
                    </label>
                    <div className="text-center px-3">
                      <Film className="w-5 h-5 text-slate-600 mx-auto mb-1" aria-hidden="true" />
                      <span className="text-[10px] font-semibold text-slate-400">
                        Prévia da CM {cmImageTargetKey} no vídeo
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Bottom Section: Filter & Edit Individual Signs CM */}
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-[#003366]">
                  Vincular Configuração de Mão (CM) aos Sinais
                </h3>
                <p className="text-xs text-slate-600">
                  Filtre os sinais pela CM e escolha ou envie a foto específica de cada sinal
                </p>
              </div>
              <div className="text-xs font-mono-tabular text-slate-600">
                {sinais.length - noCmCount} com CM · {noCmCount} sem CM
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedAdminCM('')}
                  className={`h-9 px-3 rounded-md font-display font-bold text-xs transition-colors cursor-pointer ${
                    selectedAdminCM === ''
                      ? 'bg-[#0056B3] text-white'
                      : 'bg-slate-100 text-[#003366] hover:bg-[#EEF4FA]'
                  }`}
                >
                  Todas ({sinais.length})
                </button>
                {ALPHABET.map((cm) => {
                  const count = adminCmCounts[cm] || 0;
                  const active = selectedAdminCM === cm;
                  const cmImg = cmImages[cm];
                  return (
                    <button
                      key={cm}
                      type="button"
                      onClick={() => {
                        setSelectedAdminCM(cm);
                        setCmImageTargetKey(cm);
                      }}
                      className={`min-w-[42px] h-9 px-2 rounded-md font-display font-bold text-xs transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                        active
                          ? 'bg-[#0056B3] text-white'
                          : count > 0 || cmImg
                            ? 'bg-white border border-slate-200 text-[#003366] hover:bg-[#EEF4FA]'
                            : 'bg-slate-50 border border-slate-200 text-slate-400'
                      }`}
                    >
                      {cmImg && (
                        <img
                          src={cmImg}
                          alt=""
                          aria-hidden="true"
                          className="w-4 h-4 rounded object-contain bg-white shrink-0"
                        />
                      )}
                      <span>{cm}</span>
                      {count > 0 && (
                        <span className={`text-[10px] font-mono-tabular ${active ? 'text-blue-100' : 'text-[#0056B3]'}`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
                {allHandshapes.map((shape) => {
                  const count = adminCmCounts[shape] || 0;
                  const active = selectedAdminCM === shape;
                  const cmImg = cmImages[shape];
                  return (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => {
                        setSelectedAdminCM(shape);
                        setCmImageTargetKey(shape);
                      }}
                      className={`h-9 px-2.5 rounded-md font-display font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        active
                          ? 'bg-[#0056B3] text-white'
                          : count > 0 || cmImg
                            ? 'bg-white border border-slate-200 text-[#003366] hover:bg-[#EEF4FA]'
                            : 'bg-slate-50 border border-slate-200 text-slate-400'
                      }`}
                    >
                      {cmImg && (
                        <img
                          src={cmImg}
                          alt=""
                          aria-hidden="true"
                          className="w-4 h-4 rounded object-contain bg-white shrink-0"
                        />
                      )}
                      <span>{shape}</span>
                      {count > 0 && (
                        <span className={`text-[10px] font-mono-tabular ${active ? 'text-blue-100' : 'text-[#0056B3]'}`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedAdminCM('__SEM_CM__')}
                  className={`h-9 px-3 rounded-md font-display font-bold text-xs transition-colors cursor-pointer ${
                    selectedAdminCM === '__SEM_CM__'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  Sem CM ({noCmCount})
                </button>
              </div>

              {filteredAdminCmSigns.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 border border-slate-200 rounded-lg">
                  Nenhum sinal encontrado para esta Configuração de Mão (CM).
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                        <th className="py-2.5 px-4">Sinal</th>
                        <th className="py-2.5 px-4">Imagem da CM</th>
                        <th className="py-2.5 px-4">CMs Detectadas</th>
                        <th className="py-2.5 px-4">Descrição da Configuração de Mão (CM)</th>
                        <th className="py-2.5 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAdminCmSigns.map((s) => {
                        const detected = extractConfiguracoesMao(s.configuracao_mao);
                        const draftVal = cmDrafts[s.id] ?? (s.configuracao_mao || '');
                        const effectiveImg =
                          s.imagem_cm || detected.map((code) => cmImages[code]).find(Boolean) || null;
                        return (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 px-4">
                              <div className="font-display font-bold text-[#003366]">{s.nome}</div>
                              <div className="text-xs text-slate-500">{s.categoria}</div>
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-11 h-11 rounded-lg border border-slate-200 bg-white flex items-center justify-center overflow-hidden shrink-0">
                                  {effectiveImg ? (
                                    <img
                                      src={effectiveImg}
                                      alt={`CM de ${s.nome}`}
                                      className="w-full h-full object-contain p-0.5"
                                    />
                                  ) : (
                                    <Hand className="w-4 h-4 text-slate-300" aria-hidden="true" />
                                  )}
                                </div>
                                <div className="flex flex-col gap-1">
                                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-semibold text-[#003366] hover:bg-slate-50 cursor-pointer whitespace-nowrap">
                                    <Upload className="w-3 h-3 text-[#0056B3]" aria-hidden="true" />
                                    <span>{s.imagem_cm ? 'Trocar' : 'Colocar imagem'}</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      disabled={savingCmId === s.id}
                                      onChange={(e) => void handleRowCmImageUpload(s, e)}
                                      className="sr-only"
                                    />
                                  </label>
                                  {s.imagem_cm && (
                                    <button
                                      type="button"
                                      disabled={savingCmId === s.id}
                                      onClick={() => void handleRowCmImageRemove(s)}
                                      className="text-[11px] font-semibold text-red-600 hover:underline text-left cursor-pointer"
                                    >
                                      Remover
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-4">
                              {detected.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {detected.map((code) => (
                                    <span
                                      key={code}
                                      className="px-2 py-0.5 rounded bg-[#EEF4FA] text-[#003366] font-mono-tabular text-xs font-bold"
                                    >
                                      {code}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-xs text-amber-700">Não definida</span>
                              )}
                            </td>
                            <td className="py-2.5 px-4 min-w-[260px]">
                              <div className="flex items-center gap-2">
                                <select
                                  aria-label={`Atalho de CM para ${s.nome}`}
                                  value=""
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    if (!val) return;
                                    setCmDrafts((prev) => ({ ...prev, [s.id]: val }));
                                  }}
                                  className="h-9 px-2 rounded-md border border-slate-300 bg-white text-xs text-slate-700"
                                >
                                  <option value="">CM...</option>
                                  {ALPHABET.map((l) => (
                                    <option key={l} value={`Configuração em ${l}`}>
                                      CM {l}
                                    </option>
                                  ))}
                                  {allHandshapes.map((sh) => (
                                    <option key={sh} value={`Mão em ${sh.toLowerCase()}`}>
                                      {sh}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={draftVal}
                                  onChange={(e) =>
                                    setCmDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                                  }
                                  placeholder="Ex.: Configuração em L"
                                  aria-label={`Configuração de mão do sinal ${s.nome}`}
                                  className="flex-1 h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                                />
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={savingCmId === s.id}
                                  onClick={() => void handleQuickSaveCm(s)}
                                  className="px-3 py-1.5 rounded-md bg-[#0056B3] text-white text-xs font-bold hover:bg-[#004494] disabled:opacity-60 cursor-pointer"
                                >
                                  {savingCmId === s.id ? 'Salvando...' : 'Salvar CM'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    populateFormForEdit(s);
                                    setAdminTab('sinais');
                                  }}
                                  className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                                >
                                  Editar sinal
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {adminTab === 'banner' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Card 1: Presenter Video Management */}
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-[#003366] flex items-center gap-2">
                <Film className="w-4 h-4 text-[#0056B3]" />
                <span>Vídeo de Apresentação (Banner)</span>
              </h2>
              <span className="text-xs font-semibold text-slate-600">
                {bannerForm.show_presenter && (bannerForm.presenter_video || bannerForm.presenter_video_url)
                  ? 'Ativo no banner'
                  : 'Removido / Oculto'}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {bannerForm.show_presenter && bannerForm.presenter_video ? (
                <div className="w-full max-w-xs mx-auto aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                  <video
                    key={bannerForm.presenter_video}
                    src={bannerForm.presenter_video}
                    controls
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : bannerForm.show_presenter && bannerForm.presenter_video_url ? (
                <div className="p-3 rounded-lg bg-[#EEF4FA] border border-[#0056B3]/20 text-xs text-[#003366] break-all">
                  Link de vídeo ativo: {bannerForm.presenter_video_url}
                </div>
              ) : (
                <div className="w-full max-w-xs mx-auto aspect-[4/3] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center p-4 text-center text-xs text-slate-500">
                  Vídeo removido do banner inicial.
                </div>
              )}

              <div className="space-y-2">
                <label className="flex flex-col items-center justify-center p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-[#EEF4FA]/50 cursor-pointer transition-colors text-center">
                  <Upload className="w-5 h-5 text-[#0056B3] mb-1" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#003366]">
                    {uploadingBannerVideo
                      ? 'Enviando vídeo MP4...'
                      : 'Cadastrar / Enviar novo vídeo (.MP4 ou .WebM)'}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    disabled={uploadingBannerVideo}
                    onChange={handleBannerVideoUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <label htmlFor="banner-video-url" className="block text-xs font-bold text-slate-700">
                  Ou informar URL externa de vídeo (YouTube, Vimeo ou .mp4)
                </label>
                <input
                  id="banner-video-url"
                  type="url"
                  value={bannerForm.presenter_video_url || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBannerForm((prev) => ({
                      ...prev,
                      presenter_video_url: val,
                      presenter_video: val.trim() ? null : prev.presenter_video,
                      show_presenter: Boolean(val.trim() || prev.presenter_video),
                    }));
                  }}
                  placeholder="https://www.youtube.com/watch?v=... ou link .mp4"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingBanner || uploadingBannerVideo}
                  onClick={() => saveBannerChanges(bannerForm)}
                  className="px-4 py-2.5 rounded-lg bg-[#0056B3] text-white text-sm font-bold hover:bg-[#004494] disabled:opacity-60 cursor-pointer"
                >
                  Salvar Vídeo
                </button>
                <button
                  type="button"
                  disabled={savingBanner}
                  onClick={() =>
                    saveBannerChanges(
                      {
                        ...bannerForm,
                        presenter_video: null,
                        presenter_video_url: null,
                        show_presenter: false,
                      },
                      'Vídeo removido do banner inicial.',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Excluir do Banner</span>
                </button>
                <button
                  type="button"
                  disabled={savingBanner}
                  onClick={() =>
                    saveBannerChanges(
                      {
                        ...bannerForm,
                        presenter_video: '/media/videos/amor.mp4',
                        presenter_video_url: null,
                        show_presenter: true,
                      },
                      'Vídeo padrão restaurado no banner.',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restaurar padrão</span>
                </button>
              </div>
            </div>
          </section>

          {/* Card 2: Right Emblem Callout Management */}
          <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-[#003366]">
                Selo Lateral (LIBRAS)
              </h2>
              <span className="text-xs font-semibold text-slate-600">
                {bannerForm.show_emblem ? 'Visível no banner' : 'Removido / Oculto'}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <label htmlFor="emblem-title" className="block text-xs font-bold text-slate-700">
                  Título do selo
                </label>
                <input
                  id="emblem-title"
                  type="text"
                  maxLength={60}
                  value={bannerForm.emblem_title}
                  onChange={(e) =>
                    setBannerForm((prev) => ({ ...prev, emblem_title: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="emblem-subtitle" className="block text-xs font-bold text-slate-700">
                  Frase institucional
                </label>
                <input
                  id="emblem-subtitle"
                  type="text"
                  maxLength={160}
                  value={bannerForm.emblem_subtitle}
                  onChange={(e) =>
                    setBannerForm((prev) => ({ ...prev, emblem_subtitle: e.target.value }))
                  }
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={savingBanner}
                  onClick={() =>
                    saveBannerChanges(
                      { ...bannerForm, show_emblem: true },
                      'Selo lateral salvo e exibido no banner.',
                    )
                  }
                  className="px-4 py-2.5 rounded-lg bg-[#0056B3] text-white text-sm font-bold hover:bg-[#004494] disabled:opacity-60 cursor-pointer"
                >
                  Salvar e Exibir Selo
                </button>

                {bannerForm.show_emblem ? (
                  <button
                    type="button"
                    disabled={savingBanner}
                    onClick={() =>
                      saveBannerChanges(
                        { ...bannerForm, show_emblem: false },
                        'Selo lateral excluído do banner inicial.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Excluir Selo do Banner</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingBanner}
                    onClick={() =>
                      saveBannerChanges(
                        { ...bannerForm, show_emblem: true },
                        'Selo lateral restaurado no banner inicial.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Restaurar Selo</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Card 3: Header & Footer Site Logo Management */}
          <section className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display font-bold text-base text-[#003366] flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#0056B3]" />
                <span>Logotipo (Cabeçalho e Rodapé)</span>
              </h2>
              <span className="text-xs font-semibold text-slate-600">
                {bannerForm.show_logo && bannerForm.site_logo ? 'Ativo no cabeçalho e rodapé' : 'Removido / Oculto'}
              </span>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-3 flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 bg-slate-50">
                {bannerForm.show_logo && bannerForm.site_logo ? (
                  <img
                    src={bannerForm.site_logo}
                    alt="Pré-visualização do logotipo"
                    referrerPolicy="no-referrer"
                    className="h-[60px] w-[60px] object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-400 text-center">Sem logotipo</span>
                )}
              </div>

              <div className="md:col-span-9 space-y-4">
                <label className="flex flex-col items-center justify-center p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-[#EEF4FA]/50 cursor-pointer transition-colors text-center">
                  <Upload className="w-5 h-5 text-[#0056B3] mb-1" aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#003366]">
                    {uploadingLogo
                      ? 'Enviando logotipo...'
                      : 'Cadastrar / Enviar nova imagem de logotipo (JPG, PNG, WebP)'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingLogo}
                    onChange={handleLogoImageUpload}
                    className="sr-only"
                  />
                </label>

                <div className="space-y-1">
                  <label htmlFor="site-logo-url" className="block text-xs font-bold text-slate-700">
                    Ou informar URL / caminho da imagem do logotipo
                  </label>
                  <input
                    id="site-logo-url"
                    type="text"
                    value={bannerForm.site_logo || ''}
                    onChange={(e) =>
                      setBannerForm((prev) => ({
                        ...prev,
                        site_logo: e.target.value,
                        show_logo: Boolean(e.target.value.trim()),
                      }))
                    }
                    placeholder="https://..."
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={savingBanner || uploadingLogo}
                    onClick={() =>
                      saveBannerChanges(
                        { ...bannerForm, show_logo: Boolean(bannerForm.site_logo) },
                        'Logotipo atualizado no cabeçalho e rodapé.',
                      )
                    }
                    className="px-4 py-2.5 rounded-lg bg-[#0056B3] text-white text-sm font-bold hover:bg-[#004494] disabled:opacity-60 cursor-pointer"
                  >
                    Salvar Logotipo
                  </button>
                  <button
                    type="button"
                    disabled={savingBanner}
                    onClick={() =>
                      saveBannerChanges(
                        { ...bannerForm, site_logo: null, show_logo: false },
                        'Logotipo removido do cabeçalho e rodapé.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Excluir Logotipo</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingBanner}
                    onClick={() =>
                      saveBannerChanges(
                        {
                          ...bannerForm,
                          site_logo: '/assets/aistudio/Imagem_ChatGPT_5_12_2026__15_07_44_e6952bff.webp',
                          show_logo: true,
                        },
                        'Logotipo padrão restaurado no cabeçalho e rodapé.',
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Restaurar padrão</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Main Split: Sign Form + Records Table */}
      {adminTab === 'sinais' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form Column */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#003366] flex items-center gap-2">
              {editingId ? <Edit3 className="w-4 h-4 text-[#0056B3]" /> : <Plus className="w-4 h-4 text-[#0056B3]" />}
              <span>{editingId ? `Editar Sinal #${editingId}` : 'Cadastrar Novo Sinal'}</span>
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <form onSubmit={handleSaveSign} className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-3 space-y-1">
                <label htmlFor="sinal-nome" className="block text-xs font-bold text-slate-700">
                  Nome do sinal *
                </label>
                <input
                  id="sinal-nome"
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: UNIVERSIDADE"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-bold text-slate-700">Letra</span>
                <div className="h-10 rounded-lg bg-[#EEF4FA] border border-slate-200 flex items-center justify-center font-display font-extrabold text-[#003366]">
                  {previewInitialLetter(nome)}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sinal-categoria" className="block text-xs font-bold text-slate-700">
                Categoria *
              </label>
              <select
                id="sinal-categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
              >
                {DEFAULT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="__custom__">Outra categoria...</option>
              </select>
            </div>

            {categoria === '__custom__' && (
              <div className="space-y-1">
                <label htmlFor="sinal-cat-custom" className="block text-xs font-bold text-slate-700">
                  Nome da nova categoria *
                </label>
                <input
                  id="sinal-cat-custom"
                  type="text"
                  required
                  value={customCategoria}
                  onChange={(e) => setCustomCategoria(e.target.value)}
                  placeholder="Ex.: Ciências Exatas"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="sinal-descricao" className="block text-xs font-bold text-slate-700">
                Descrição e significado *
              </label>
              <textarea
                id="sinal-descricao"
                required
                rows={3}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Explique o significado e contexto de uso do sinal..."
                className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
              />
            </div>

            {/* Visible Configuração de Mão (CM) & Video Corner Image Section */}
            <div className="rounded-xl border border-[#0056B3]/20 bg-[#EEF4FA]/60 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#003366] flex items-center gap-1.5">
                  <Hand className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
                  <span>Configuração de Mão (CM) e Imagem no Vídeo</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAdminTab('cm')}
                  className="px-2.5 py-1 rounded-md bg-white border border-[#0056B3]/30 text-[11px] font-bold text-[#0056B3] hover:bg-[#0056B3] hover:text-white transition-colors cursor-pointer"
                >
                  Colocar fotos A–Z e formas de mão
                </button>
              </div>

              <div className="space-y-2">
                <select
                  id="cm-preset-select"
                  aria-label="Selecionar atalho de Configuração de Mão (CM)"
                  value=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    setConfiguracaoMao(val);
                  }}
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                >
                  <option value="">Selecionar CM (A–Z ou formato)...</option>
                  {ALPHABET.map((letter) => (
                    <option key={letter} value={`Configuração em ${letter}`}>
                      Configuração de Mão (CM) {letter}
                    </option>
                  ))}
                  {allHandshapes.map((shape) => (
                    <option key={shape} value={`Mão em ${shape.toLowerCase()}`}>
                      CM {shape}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={configuracaoMao}
                  onChange={(e) => setConfiguracaoMao(e.target.value)}
                  placeholder="Descrição da CM (ex.: Configuração em L)"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>

              {Object.keys(cmImages).length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-semibold text-slate-600">
                    Usar foto já enviada (A–Z / formas de mão):
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(cmImages).map(([key, imgPath]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => void handleSelectExistingCmPhotoForSign(imgPath)}
                        title={`Usar foto de ${key} neste sinal`}
                        className={`p-1 rounded-md border bg-white inline-flex items-center gap-1 cursor-pointer transition-colors ${
                          imagemCm === imgPath
                            ? 'border-[#0056B3] ring-2 ring-[#0056B3]/25'
                            : 'border-slate-200 hover:border-[#0056B3]'
                        }`}
                      >
                        <img src={imgPath} alt={`CM ${key}`} className="w-6 h-6 object-contain rounded" />
                        <span className="text-[10px] font-bold text-[#003366] pr-0.5">{key}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Interactive Video Preview with Top-Left CM Slot */}
              {(() => {
                const formDetectedCms = extractConfiguracoesMao(configuracaoMao);
                const fallbackGlobalCm = formDetectedCms.map((code) => cmImages[code]).find(Boolean) || null;
                const previewCmSrc = imagemCm || fallbackGlobalCm;
                return (
                  <div className="space-y-2">
                    <div className="bg-slate-950 aspect-[16/10] w-full rounded-xl overflow-hidden border border-slate-800 relative flex items-center justify-center">
                      {/* Clickable top-left CM image slot */}
                      <label
                        title="Clique para colocar ou trocar a imagem da CM no canto do vídeo"
                        className="absolute top-2.5 left-2.5 z-10 cursor-pointer group"
                      >
                        {previewCmSrc ? (
                          <div className="w-16 h-20 rounded-xl bg-white/95 border-2 border-[#0056B3] shadow-lg overflow-hidden flex flex-col">
                            <div className="flex-1 p-1 flex items-center justify-center overflow-hidden">
                              <img
                                src={previewCmSrc}
                                alt="Prévia da CM no vídeo"
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <span className="bg-[#003366] group-hover:bg-[#0056B3] text-white text-[9px] font-display font-bold text-center py-0.5 px-1 transition-colors">
                              {imagemCm ? 'Trocar CM' : 'Padrão CM'}
                            </span>
                          </div>
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-[#0B3D70] group-hover:bg-[#0056B3] border border-blue-300/40 shadow-lg flex flex-col items-center justify-center text-white transition-colors">
                            <span className="font-display font-extrabold text-sm leading-none">cm</span>
                            <span className="text-[9px] text-blue-100 mt-1">
                              {uploadingSignCmImage ? 'Enviando...' : 'Colocar'}
                            </span>
                          </div>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingSignCmImage}
                          onChange={handleSignCmImageUpload}
                          className="sr-only"
                        />
                      </label>

                      {videoArquivo ? (
                        <video
                          key={videoArquivo}
                          src={videoArquivo}
                          controls
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-contain"
                        />
                      ) : videoUrl && /\.(mp4|webm|ogg)(\?.*)?$/i.test(videoUrl.trim()) ? (
                        <video
                          key={videoUrl.trim()}
                          src={videoUrl.trim()}
                          controls
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="text-center px-6 text-slate-300 space-y-1">
                          <span className="block font-display font-bold text-xs text-white">
                            Prévia do Vídeo {nome ? `— ${nome.toUpperCase()}` : ''}
                          </span>
                          <span className="block text-[11px] text-slate-400">
                            Clique em <strong>cm</strong> no canto para enviar a imagem da mão e anexe o vídeo abaixo
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0056B3] text-white text-xs font-bold hover:bg-[#004494] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {uploadingSignCmImage
                              ? 'Enviando...'
                              : imagemCm
                                ? 'Trocar imagem da CM'
                                : 'Colocar imagem da CM'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingSignCmImage}
                            onChange={handleSignCmImageUpload}
                            className="sr-only"
                          />
                        </label>

                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-[#003366] text-xs font-bold hover:bg-slate-50 cursor-pointer">
                          <Film className="w-3.5 h-3.5 text-[#0056B3]" aria-hidden="true" />
                          <span>
                            {uploadingVideo
                              ? 'Enviando vídeo...'
                              : videoArquivo
                                ? 'Trocar vídeo MP4'
                                : 'Colocar vídeo MP4'}
                          </span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm"
                            disabled={uploadingVideo}
                            onChange={handleVideoFileUpload}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {imagemCm ? (
                        <button
                          type="button"
                          onClick={() => void handleSignCmImageRemove()}
                          className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                        >
                          Remover imagem CM
                        </button>
                      ) : fallbackGlobalCm ? (
                        <span className="text-[11px] text-slate-600">
                          Usando imagem padrão da CM {formDetectedCms[0]}
                        </span>
                      ) : null}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Optional Libras linguistic fields */}
            <details className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
              <summary className="text-xs font-bold text-[#003366] cursor-pointer select-none">
                Outros parâmetros da Libras (opcional)
              </summary>
              <div className="mt-3 space-y-2.5">
                <input
                  type="text"
                  value={pontoArticulacao}
                  onChange={(e) => setPontoArticulacao(e.target.value)}
                  placeholder="Ponto de articulação (ex.: Espaço neutro, queixo)"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
                <input
                  type="text"
                  value={movimento}
                  onChange={(e) => setMovimento(e.target.value)}
                  placeholder="Movimento (ex.: Circular suave para frente)"
                  className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                />
              </div>
            </details>

            {/* Video Source Controls */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <span className="block text-xs font-bold text-slate-700">
                Vídeo do sinal (MP4 local ou Link externo)
              </span>

              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setVideoMode('upload')}
                  className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    videoMode === 'upload' ? 'bg-white text-[#003366] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload MP4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setVideoMode('url')}
                  className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    videoMode === 'url' ? 'bg-white text-[#003366] shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Link URL</span>
                </button>
              </div>

              {videoMode === 'upload' ? (
                <div className="space-y-2">
                  <label className="flex flex-col items-center justify-center p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-[#EEF4FA]/50 cursor-pointer transition-colors text-center">
                    <Film className="w-6 h-6 text-[#0056B3] mb-1.5" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#003366]">
                      {uploadingVideo ? 'Enviando vídeo MP4...' : 'Selecionar arquivo .MP4 ou .WebM (máx. 50MB)'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      disabled={uploadingVideo}
                      onChange={handleVideoFileUpload}
                      className="sr-only"
                    />
                  </label>

                  {videoArquivo && (
                    <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tabular text-emerald-900 truncate">{videoArquivo}</span>
                      <button
                        type="button"
                        onClick={() => setVideoArquivo(null)}
                        className="text-red-700 font-semibold hover:underline shrink-0 cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <input
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... ou link .mp4"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
                  />
                  <p className="text-[11px] text-slate-500">
                    Aceita links diretos MP4 ou URLs do YouTube / Vimeo.
                  </p>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || uploadingVideo}
              className="w-full h-11 rounded-lg bg-[#0056B3] text-white font-display font-bold text-sm hover:bg-[#004494] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? 'Salvando...' : editingId ? 'Salvar Alterações' : 'Cadastrar Sinal'}
            </button>
          </form>
        </section>

        {/* Records Table Column */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display font-bold text-base text-[#003366]">
                Registros no Banco SQLite ({filteredSigns.length})
              </h2>
              {sinais.length > 0 && (
                confirmClearAll ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearAllSigns}
                      className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                    >
                      Confirmar exclusão de todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-2.5 py-1 rounded bg-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Limpar todos</span>
                  </button>
                )
              )}
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={tableFilter}
                onChange={(e) => setTableFilter(e.target.value)}
                placeholder="Filtrar tabela..."
                aria-label="Filtrar registros na tabela"
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0056B3]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-bold text-slate-600">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Sinal</th>
                  <th className="py-3 px-4">CM / Imagem</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Mídia</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tableLoading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Carregando registros...
                    </td>
                  </tr>
                ) : filteredSigns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      Nenhum sinal encontrado com esse filtro.
                    </td>
                  </tr>
                ) : (
                  filteredSigns.map((item) => {
                    const rowCms = extractConfiguracoesMao(item.configuracao_mao);
                    const rowCmImg =
                      item.imagem_cm || rowCms.map((code) => cmImages[code]).find(Boolean) || null;
                    return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-500">
                        #{String(item.id).padStart(3, '0')}
                      </td>
                      <td className="py-3 px-4 font-display font-bold text-[#003366]">
                        {item.nome}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <label
                            title={`Colocar/trocar imagem da CM de ${item.nome}`}
                            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:border-[#0056B3] flex items-center justify-center overflow-hidden shrink-0 cursor-pointer"
                          >
                            {rowCmImg ? (
                              <img
                                src={rowCmImg}
                                alt={`CM de ${item.nome}`}
                                className="w-full h-full object-contain p-0.5"
                              />
                            ) : (
                              <span className="text-[10px] font-bold text-[#0056B3]">+ CM</span>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={savingCmId === item.id}
                              onChange={(e) => void handleRowCmImageUpload(item, e)}
                              className="sr-only"
                            />
                          </label>
                          <span className="text-xs font-mono-tabular font-semibold text-slate-700">
                            {rowCms.length > 0 ? rowCms.join(', ') : '—'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{item.categoria}</td>
                      <td className="py-3 px-4 text-xs">
                        <div className="flex items-center gap-2">
                          {item.video_arquivo ? (
                            <span className="text-emerald-700 font-semibold">MP4 Local</span>
                          ) : item.video_url ? (
                            <span className="text-[#0056B3] font-semibold">Link URL</span>
                          ) : (
                            <span className="text-slate-400">Sem vídeo</span>
                          )}
                          <label
                            title={`Enviar ou trocar vídeo MP4 de ${item.nome}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 bg-white hover:border-[#0056B3] text-[11px] font-semibold text-[#003366] cursor-pointer whitespace-nowrap"
                          >
                            <Film className="w-3 h-3 text-[#0056B3]" aria-hidden="true" />
                            <span>{item.video_arquivo ? 'Trocar' : '+ Vídeo'}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm"
                              disabled={savingCmId === item.id}
                              onChange={(e) => void handleRowVideoUpload(item, e)}
                              className="sr-only"
                            />
                          </label>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewSign(item)}
                            title="Visualizar sinal"
                            aria-label={`Visualizar ${item.nome}`}
                            className="p-2 rounded-md text-slate-600 hover:text-[#0056B3] hover:bg-[#EEF4FA] cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => populateFormForEdit(item)}
                            title="Editar sinal"
                            aria-label={`Editar ${item.nome}`}
                            className="p-2 rounded-md text-slate-600 hover:text-[#0056B3] hover:bg-[#EEF4FA] cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          {deleteConfirmId === item.id ? (
                            <div className="inline-flex items-center gap-1 ml-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteSign(item.id)}
                                className="px-2 py-1 rounded bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId(null)}
                                className="px-2 py-1 rounded bg-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-300 cursor-pointer"
                              >
                                Não
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(item.id)}
                              title="Excluir sinal"
                              aria-label={`Excluir ${item.nome}`}
                              className="p-2 rounded-md text-slate-600 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      )}
    </div>
  );
}
