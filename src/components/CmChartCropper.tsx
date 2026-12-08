import { Crop, Upload, X } from 'lucide-react';
import { type ChangeEvent, type PointerEvent, useEffect, useRef, useState } from 'react';

interface CmChartCropperProps {
  targetKey: string;
  allKeys: string[];
  cmImages: Record<string, string>;
  uploading: boolean;
  onSelectKey: (key: string) => void;
  onSaveCrop: (key: string, file: File) => Promise<void>;
  onClose: () => void;
}

interface CropBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function CmChartCropper({
  targetKey,
  allKeys,
  cmImages,
  uploading,
  onSelectKey,
  onSaveCrop,
  onClose,
}: CmChartCropperProps) {
  const [chartUrl, setChartUrl] = useState<string | null>(null);
  const [cropBox, setCropBox] = useState<CropBox | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [savingCrop, setSavingCrop] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    return () => {
      if (chartUrl) URL.revokeObjectURL(chartUrl);
    };
  }, [chartUrl]);

  const loadChartFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (chartUrl) URL.revokeObjectURL(chartUrl);
    setChartUrl(URL.createObjectURL(file));
    setCropBox(null);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) loadChartFile(file);
  };

  const getRelativePct = (e: PointerEvent<HTMLDivElement>): { x: number; y: number } | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!chartUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePct(e);
    if (!pt) return;
    setDragStart(pt);
    setCropBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    const pt = getRelativePct(e);
    if (!pt) return;
    const x = Math.min(dragStart.x, pt.x);
    const y = Math.min(dragStart.y, pt.y);
    const w = Math.abs(pt.x - dragStart.x);
    const h = Math.abs(pt.y - dragStart.y);
    setCropBox({ x, y, w, h });
  };

  const handlePointerUp = () => {
    setDragStart(null);
  };

  // Update live preview canvas whenever cropBox changes
  useEffect(() => {
    const img = imgRef.current;
    const canvas = previewCanvasRef.current;
    if (!img || !canvas || !cropBox || cropBox.w < 1 || cropBox.h < 1 || !img.naturalWidth) {
      return;
    }

    const sx = (cropBox.x / 100) * img.naturalWidth;
    const sy = (cropBox.y / 100) * img.naturalHeight;
    const sw = Math.max(1, (cropBox.w / 100) * img.naturalWidth);
    const sh = Math.max(1, (cropBox.h / 100) * img.naturalHeight);

    const size = 160;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const scale = Math.min(size / sw, size / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (size - dw) / 2;
    const dy = (size - dh) / 2;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }, [cropBox]);

  const handleConfirmCrop = async () => {
    const img = imgRef.current;
    if (!img || !cropBox || cropBox.w < 1 || cropBox.h < 1 || !img.naturalWidth) return;

    const sx = (cropBox.x / 100) * img.naturalWidth;
    const sy = (cropBox.y / 100) * img.naturalHeight;
    const sw = Math.max(8, Math.round((cropBox.w / 100) * img.naturalWidth));
    const sh = Math.max(8, Math.round((cropBox.h / 100) * img.naturalHeight));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = sw;
    outCanvas.height = sh;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

    setSavingCrop(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob((b) => resolve(b), 'image/png'),
      );
      if (!blob) return;
      const safeName = targetKey.replace(/[^a-zA-Z0-9_-]/g, '_');
      const file = new File([blob], `cm-${safeName}.png`, { type: 'image/png' });
      await onSaveCrop(targetKey, file);

      // Advance automatically to the next key without photo (or next key in sequence)
      const currentIdx = allKeys.indexOf(targetKey);
      const nextEmpty =
        allKeys.slice(currentIdx + 1).find((k) => !cmImages[k]) ||
        allKeys[currentIdx + 1];
      if (nextEmpty) {
        onSelectKey(nextEmpty);
      }
      setCropBox(null);
    } finally {
      setSavingCrop(false);
    }
  };

  return (
    <div
      onPaste={(e) => {
        const items = Array.from(e.clipboardData?.items || []);
        const imgItem = items.find((item) => item.type.startsWith('image/'));
        const pasted = imgItem?.getAsFile();
        if (pasted) {
          e.preventDefault();
          loadChartFile(pasted);
        }
      }}
      className="rounded-xl border border-[#0056B3]/30 bg-[#EEF4FA]/60 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Crop className="w-4 h-4 text-[#0056B3]" aria-hidden="true" />
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#003366]">
              Recortar letras e formas de mão de uma única foto do alfabeto em Libras
            </h3>
            <p className="text-[11px] text-slate-600">
              Envie ou cole (Ctrl+V) uma imagem com o alfabeto em Libras, arraste o mouse sobre a mão desejada e clique em salvar.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar ferramenta de recorte"
          className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!chartUrl ? (
        <label className="flex flex-col items-center justify-center p-8 rounded-xl border-2 border-dashed border-[#0056B3]/40 bg-white hover:bg-slate-50 cursor-pointer transition-colors text-center">
          <Upload className="w-7 h-7 text-[#0056B3] mb-2" aria-hidden="true" />
          <span className="text-xs sm:text-sm font-bold text-[#003366]">
            Selecionar foto do quadro do alfabeto em Libras (ou cole com Ctrl+V)
          </span>
          <span className="text-[11px] text-slate-500 mt-1">
            Depois você recorta cada letra de A–Z e forma de mão direto aqui
          </span>
          <input type="file" accept="image/*" onChange={handleFileChange} className="sr-only" />
        </label>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8 space-y-2">
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              className="relative inline-block max-w-full rounded-lg overflow-hidden border border-slate-300 bg-white select-none touch-none cursor-crosshair"
            >
              <img
                ref={imgRef}
                src={chartUrl}
                alt="Quadro do alfabeto em Libras para recorte"
                draggable={false}
                className="max-h-[420px] w-auto block pointer-events-none"
              />
              {cropBox && cropBox.w > 0.5 && cropBox.h > 0.5 && (
                <div
                  style={{
                    left: `${cropBox.x}%`,
                    top: `${cropBox.y}%`,
                    width: `${cropBox.w}%`,
                    height: `${cropBox.h}%`,
                  }}
                  className="absolute border-2 border-[#FACC15] bg-[#0056B3]/20 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)] pointer-events-none"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Arraste sobre a mão correspondente à CM <strong>{targetKey}</strong>.
              </span>
              <label className="text-[#0056B3] font-semibold hover:underline cursor-pointer">
                Trocar imagem base
                <input type="file" accept="image/*" onChange={handleFileChange} className="sr-only" />
              </label>
            </div>
          </div>

          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="space-y-1">
              <label htmlFor="crop-target-select" className="block text-xs font-bold text-[#003366]">
                Salvar recorte na letra / forma:
              </label>
              <select
                id="crop-target-select"
                value={targetKey}
                onChange={(e) => onSelectKey(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-slate-300 bg-white text-xs font-bold text-[#003366]"
              >
                {allKeys.map((k) => (
                  <option key={k} value={k}>
                    {k} {cmImages[k] ? '✓' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col items-center justify-center p-3 rounded-lg border border-slate-200 bg-slate-50">
              {cropBox && cropBox.w >= 1 && cropBox.h >= 1 ? (
                <canvas
                  ref={previewCanvasRef}
                  className="w-28 h-28 rounded-lg border border-slate-200 bg-white"
                />
              ) : (
                <div className="w-28 h-28 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-400 text-center p-2">
                  Prévia do recorte
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!cropBox || cropBox.w < 1 || cropBox.h < 1 || savingCrop || uploading}
              onClick={() => void handleConfirmCrop()}
              className="w-full h-10 rounded-lg bg-[#0056B3] text-white text-xs font-bold hover:bg-[#004494] disabled:opacity-50 cursor-pointer"
            >
              {savingCrop || uploading
                ? 'Salvando recorte...'
                : `Salvar foto em "${targetKey}"`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
