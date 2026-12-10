import React, { useState } from 'react';
import { Download, Monitor, Check, Copy, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard restricted
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-sky-950/70 border-sky-500/60 text-sky-300 hover:bg-sky-900/70'
            : 'bg-[#151b26] border-neutral-800 text-slate-300 hover:border-neutral-700 hover:text-sky-300'
        }`}
        title={
          isInstallable
            ? 'Instalar Kontrast Live Studio como aplicativo no Windows'
            : 'Como instalar diretamente no Windows'
        }
      >
        <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className="hidden 2xl:inline">Instalar App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#0e1219] border border-neutral-800 shadow-2xl overflow-hidden text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-neutral-800/80 bg-[#0b0e14] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Monitor className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold text-slate-100">
                  {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar no Windows'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs leading-relaxed text-slate-300">
              {isIOS ? (
                <ol className="list-decimal list-inside space-y-2">
                  <li>
                    Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                  </li>
                  <li>
                    Role até encontrar e toque em <strong>Adicionar à Tela de Início</strong>.
                  </li>
                </ol>
              ) : (
                <>
                  <p className="text-slate-400">
                    O Kontrast Live Studio já está configurado como aplicativo instalável (PWA) para rodar em janela própria no Menu Iniciar e Área de Trabalho do Windows:
                  </p>
                  <ol className="list-decimal list-inside space-y-2 bg-[#080a0f] border border-neutral-800/80 rounded-xl p-3.5">
                    <li>
                      Se estiver dentro do painel de preview, abra o link do app diretamente em uma aba do{' '}
                      <strong className="text-slate-100">Microsoft Edge</strong> ou{' '}
                      <strong className="text-slate-100">Google Chrome</strong>.
                    </li>
                    <li>
                      Clique no ícone de <strong className="text-sky-300">Instalar App</strong> na barra de endereços ou neste botão superior.
                    </li>
                    <li>
                      Pelo menu do navegador: <strong>... → Aplicativos → Instalar este site como um aplicativo</strong> (Edge) ou <strong>⋮ → Transmitir, salvar e compartilhar → Instalar página como aplicativo</strong> (Chrome).
                    </li>
                  </ol>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={typeof window !== 'undefined' ? window.location.href : ''}
                      className="flex-1 h-8 bg-[#080a0f] border border-neutral-800 rounded-lg px-2.5 text-[11px] font-mono text-slate-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#151b26] hover:bg-slate-800 border border-neutral-700 text-slate-200 font-medium shrink-0 transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-300">Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-sky-400" />
                          <span>Copiar link</span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-neutral-800/80 bg-[#0b0e14] flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
