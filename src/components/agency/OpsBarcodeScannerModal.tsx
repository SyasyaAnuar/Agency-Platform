import React, { useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode, X } from 'lucide-react';
import { AppLanguage } from '../../types/agency';

interface DetectedBarcodeLike {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcodeLike[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

interface OpsBarcodeScannerModalProps {
  language: AppLanguage;
  mode: 'pos' | 'register';
  onDetected: (code: string) => void;
  onClose: () => void;
}

export const OpsBarcodeScannerModal: React.FC<OpsBarcodeScannerModalProps> = ({
  language,
  mode,
  onDetected,
  onClose,
}) => {
  const isMs = language === 'ms';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [detectorSupported, setDetectorSupported] = useState(true);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    let timerId: number | null = null;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCamError(
            isMs
              ? 'Kamera pelayar tidak tersedia. Anda masih boleh guna pengimbas USB/Bluetooth atau taip kod secara manual di bawah.'
              : 'Browser camera unavailable. You can still use a USB/Bluetooth scanner or enter the code below.'
          );
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        const DetectorClass = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
          .BarcodeDetector;
        if (!DetectorClass) {
          setDetectorSupported(false);
          return;
        }

        const detector = new DetectorClass({
          formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
        });

        const scanFrame = async () => {
          if (!active || !videoRef.current || videoRef.current.readyState < 2) {
            if (active) timerId = window.setTimeout(scanFrame, 350);
            return;
          }
          try {
            const results = await detector.detect(videoRef.current);
            const first = results.find((r) => Boolean(r.rawValue?.trim()));
            if (first?.rawValue && active) {
              const code = first.rawValue.trim();
              onDetected(code);
              onClose();
              return;
            }
          } catch {
            // Keep scanning on transient frame errors
          }
          if (active) {
            timerId = window.setTimeout(scanFrame, 300);
          }
        };

        timerId = window.setTimeout(scanFrame, 400);
      } catch (err) {
        if (active) {
          setCamError(
            err instanceof Error
              ? err.message
              : isMs
              ? 'Akses kamera ditolak. Sila benarkan kebenaran kamera atau guna pengimbas USB.'
              : 'Camera access denied. Allow camera permission or use a USB scanner.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      active = false;
      if (timerId !== null) window.clearTimeout(timerId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [isMs, onClose, onDetected]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
          <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>
            {mode === 'register'
              ? isMs
                ? 'Imbas Kod Bar Produk Baru (Daftar Retail)'
                : 'Scan New Product Barcode (Retail Setup)'
              : isMs
              ? 'Imbas Kod Bar / QR Untuk Tambah ke Bil POS'
              : 'Scan Barcode / QR to Add to POS Cart'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:text-slate-900"
          aria-label="Close scanner"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {camError ? (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
          {camError}
        </div>
      ) : (
        <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-black aspect-video max-h-56 w-full flex items-center justify-center">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 border-2 border-blue-500/80 h-16 rounded-lg" />
        </div>
      )}

      {!detectorSupported && !camError && (
        <p className="text-[11px] text-amber-600 dark:text-amber-400">
          {isMs
            ? 'Pelayar ini tidak menyokong pengesan kod bar automatik terbina dalam. Anda boleh imbas menggunakan pengimbas USB/Bluetooth (plug & play) atau taip kod di bawah.'
            : 'Built-in auto barcode detector is unsupported in this browser; plug-and-play USB/Bluetooth scanners or manual entry below work anytime.'}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!manualCode.trim()) return;
          onDetected(manualCode.trim());
          onClose();
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <ScanBarcode className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={
              isMs
                ? 'Atau tembak scanner USB / taip kod bar (cth: 9556001234567)...'
                : 'Or scan via USB scanner / enter barcode manually...'
            }
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs font-mono min-h-[38px]"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-blue-600 text-white px-3.5 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap"
        >
          {isMs ? 'Guna Kod' : 'Apply Code'}
        </button>
      </form>
    </div>
  );
};
