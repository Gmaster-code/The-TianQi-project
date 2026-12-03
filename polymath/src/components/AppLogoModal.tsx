import React, { useState } from 'react';
import { AppWindow, Download, ImagePlus, RotateCcw, X } from 'lucide-react';
import {
  generateLogoIcoBlob,
  renderLogoToPngBytes,
} from '../utils/iconGenerator';

export interface BrandingConfig {
  appName: string;
  logoDataUrl: string | null;
  iconBg: string;
  iconRadius: number;
}

interface AppLogoModalProps {
  open: boolean;
  onClose: () => void;
  branding: BrandingConfig;
  onChangeBranding: (next: BrandingConfig) => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const AppLogoModal: React.FC<AppLogoModalProps> = ({
  open,
  onClose,
  branding,
  onChangeBranding,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPWA,
}) => {
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!open) return null;

  const activeLogoSrc = branding.logoDataUrl || '/icon.svg';

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeBranding({ ...branding, logoDataUrl: reader.result });
      }
    };
    reader.onerror = () => setErrMsg('No se pudo leer la imagen seleccionada.');
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadIco = async () => {
    setBusyMsg('Generando icon.ico...');
    setErrMsg(null);
    try {
      const blob = await generateLogoIcoBlob(
        activeLogoSrc,
        branding.iconRadius,
        branding.iconBg
      );
      triggerBlobDownload(blob, 'icon.ico');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Error generando ICO');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleDownloadPng = async () => {
    setBusyMsg('Generando icon-512.png...');
    setErrMsg(null);
    try {
      const bytes = await renderLogoToPngBytes(
        activeLogoSrc,
        512,
        branding.iconRadius,
        branding.iconBg
      );
      const blob = new Blob([bytes as unknown as BlobPart], { type: 'image/png' });
      triggerBlobDownload(blob, 'icon.png');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Error generando PNG');
    } finally {
      setBusyMsg(null);
    }
  };

  const radiusPct = Math.round((branding.iconRadius / 0.5) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Logo y aplicación de escritorio"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col pm-panel overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b pm-subhead">
          <div>
            <h2 className="text-base font-semibold">
              Logo personalizado y aplicación de escritorio (.exe / PWA)
            </h2>
            <p className="text-xs" style={{ color: 'var(--pm-muted)' }}>
              Cambia el icono y nombre de la app o genera los archivos para compilar tu .exe
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración de logo y app"
            className="pm-btn pm-btn-ghost p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Logo & Brand Customization */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 flex flex-col items-center gap-2">
              <div
                className="w-24 h-24 border flex items-center justify-center overflow-hidden shadow-inner"
                style={{
                  borderColor: 'var(--pm-line)',
                  backgroundColor: branding.iconBg === 'transparent' ? 'transparent' : branding.iconBg,
                  borderRadius: `${Math.round(branding.iconRadius * 96)}px`,
                }}
              >
                <img
                  src={activeLogoSrc}
                  alt="Vista previa del logo"
                  data-testid="modal-logo-preview"
                  className="w-4/5 h-4/5 object-contain"
                />
              </div>
              <span className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
                Vista previa del icono
              </span>
            </div>

            <div className="sm:col-span-8 space-y-3">
              <div>
                <label
                  htmlFor="brand-name-input"
                  className="block text-xs font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Nombre de la aplicación
                </label>
                <input
                  id="brand-name-input"
                  type="text"
                  value={branding.appName}
                  onChange={(e) =>
                    onChangeBranding({ ...branding, appName: e.target.value })
                  }
                  placeholder="PolyMath"
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="pm-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Subir logo (PNG/SVG/JPG)
                  <input
                    data-testid="upload-logo-input"
                    type="file"
                    accept="image/*"
                    onChange={handleUploadLogo}
                    className="hidden"
                  />
                </label>

                {branding.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeBranding({ ...branding, logoDataUrl: null })
                    }
                    className="pm-btn pm-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar original
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Fondo del icono
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={branding.iconBg === 'transparent' ? '#090e17' : branding.iconBg}
                      onChange={(e) =>
                        onChangeBranding({ ...branding, iconBg: e.target.value })
                      }
                      className="w-9 h-7 rounded cursor-pointer pm-input p-0.5"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeBranding({
                          ...branding,
                          iconBg:
                            branding.iconBg === 'transparent'
                              ? '#090e17'
                              : 'transparent',
                        })
                      }
                      className="pm-btn pm-btn-ghost px-2 py-1 text-[11px]"
                    >
                      {branding.iconBg === 'transparent' ? 'Transparente' : 'Sólido'}
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    <span>Redondeo</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(branding.iconRadius * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.5}
                    step={0.02}
                    value={branding.iconRadius}
                    onChange={(e) =>
                      onChangeBranding({
                        ...branding,
                        iconRadius: Number(e.target.value),
                      })
                    }
                    className="w-full pm-range"
                    style={{ '--fill': `${radiusPct}%` } as React.CSSProperties}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Icon downloads for .exe */}
          <div
            className="rounded-lg border p-3.5 space-y-2.5"
            style={{ background: 'var(--pm-panel2)', borderColor: 'var(--pm-line)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold">
                  1. Instalar como aplicación directa (sin compilar)
                </div>
                <div className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
                  {isInstalled
                    ? 'Ya estás ejecutando PolyMath como aplicación independiente.'
                    : isInstallable
                    ? 'Disponible: crea una ventana independiente en tu escritorio y funciona sin internet.'
                    : isIOS
                    ? 'En Safari iOS pulsa Compartir → Añadir a pantalla de inicio.'
                    : 'En Chrome o Edge, abre el menú del navegador → "Instalar aplicación" (o el icono de instalar en la barra de direcciones).'}
                </div>
              </div>
              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={onInstallPWA}
                  className="pm-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <AppWindow className="w-3.5 h-3.5" />
                  Instalar App ahora
                </button>
              )}
            </div>
          </div>

          <div
            className="rounded-lg border p-3.5 space-y-2.5"
            style={{ background: 'var(--pm-panel2)', borderColor: 'var(--pm-line)' }}
          >
            <div className="text-xs font-semibold">
              2. Generar ejecutable Windows (.exe) con tu logo
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--pm-muted)' }}>
              El proyecto incluye <code className="font-mono">electron/main.cjs</code> y{' '}
              <code className="font-mono">electron-builder.json</code>. Descarga tu logo ya convertido a{' '}
              <code className="font-mono">.ico</code> y <code className="font-mono">.png</code>, colócalos en la carpeta{' '}
              <code className="font-mono">build/</code> y ejecuta en tu PC:
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="download-ico-btn"
                onClick={handleDownloadIco}
                className="pm-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar icon.ico (para .exe)
              </button>
              <button
                type="button"
                data-testid="download-png-btn"
                onClick={handleDownloadPng}
                className="pm-btn pm-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar icon.png (512×512)
              </button>
            </div>
            <pre
              className="p-2.5 rounded border text-[11px] font-mono overflow-x-auto"
              style={{ background: 'var(--pm-panel-solid)', borderColor: 'var(--pm-line)' }}
            >
{`npm install
npm install -D electron electron-builder
npm run build && npx electron-builder --win`}
            </pre>
            {busyMsg && <p className="text-xs text-cyan-400">{busyMsg}</p>}
            {errMsg && <p className="text-xs text-rose-400">{errMsg}</p>}
          </div>
        </div>
      </div>
    </div>
  );
};
