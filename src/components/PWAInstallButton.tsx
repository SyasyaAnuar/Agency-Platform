import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'toolbar' | 'inline';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'toolbar' }) => {
  const { isInstallable, isInstalled, isIOS, isWindows, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className={
          variant === 'toolbar'
            ? 'inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2EE] dark:border-[#2C2C3A] bg-white dark:bg-[#191922] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[#F5F3FA] dark:hover:bg-[#232330] transition-colors whitespace-nowrap shrink-0 min-h-[38px] sm:min-h-[40px]'
            : 'inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{isInstallable ? 'Install App' : isIOS ? 'Install on iOS' : 'Android & Desktop App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="pwa-install-title"
                  className="text-lg font-semibold text-slate-900 dark:text-slate-100"
                >
                  Install Wayline on Android, iOS, or Desktop
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Run your specialized AI agency as a standalone mobile app with offline agent specs and cloud sync.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <Smartphone className="w-4 h-4 text-blue-600" />
                  <span>Android (Chrome / Edge)</span>
                </div>
                <p className="mt-1.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                  Open the browser menu (three dots) and tap <strong>Install app</strong> or{' '}
                  <strong>Add to Home screen</strong> to launch Wayline full-screen from your Android launcher.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <Share className="w-4 h-4 text-blue-600" />
                  <span>iOS & iPadOS (Safari)</span>
                </div>
                <p className="mt-1.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                  Tap the <strong>Share</strong> button in Safari, scroll down, and tap{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <Monitor className="w-4 h-4 text-blue-600" />
                  <span>Desktop (Chrome / Edge{isWindows ? ' — Windows detected' : ''})</span>
                </div>
                <p className="mt-1.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                  Click the <strong>Install</strong> icon in the address bar or open browser settings and choose{' '}
                  <strong>Apps &gt; Install this site as an app</strong>.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              {isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors min-h-[44px]"
                >
                  Install Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg bg-slate-100 dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors min-h-[44px]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
