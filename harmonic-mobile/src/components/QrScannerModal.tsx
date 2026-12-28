import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { X, Camera, AlertCircle } from "lucide-react";

interface Props {
  onScanSuccess: (rawText: string) => void;
  onClose: () => void;
}

export const QrScannerModal: React.FC<Props> = ({ onScanSuccess, onClose }) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onScanRef = useRef(onScanSuccess);
  onScanRef.current = onScanSuccess;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const elementId = "vx-qr-reader";
    const scanner = new Html5Qrcode(elementId);
    scannerRef.current = scanner;

    const safeStop = async () => {
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
      } catch {
        // ignore
      }
      try {
        scanner.clear();
      } catch {
        // ignore
      }
    };

    scanner
      .start(
        { facingMode: "environment" },
        { fps: 12, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          if (!active) return;
          active = false;
          safeStop().finally(() => onScanRef.current(decodedText));
        },
        () => {
          // ignore per-frame scan misses
        }
      )
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? `Camera unavailable: ${err.message}. You can enter the 6-digit code manually.`
            : "Camera permission denied. Use manual pairing code instead."
        );
      });

    return () => {
      active = false;
      safeStop();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col safe-pt safe-pb">
      <div className="flex items-center justify-between px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Camera className="w-4 h-4 text-cyan-400" />
          Scan Desktop QR Code
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-full bg-white/10 text-white active:scale-95 transition"
          aria-label="Close scanner"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-5">
        {error ? (
          <div className="max-w-xs rounded-2xl p-5 bg-rose-500/15 border border-rose-500/30 text-center space-y-2">
            <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
            <p className="text-xs text-rose-200 leading-relaxed">{error}</p>
            <button
              onClick={onClose}
              className="mt-2 px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white"
            >
              Use Manual Code
            </button>
          </div>
        ) : (
          <div className="w-full max-w-sm space-y-4">
            <div
              id="vx-qr-reader"
              className="w-full rounded-3xl overflow-hidden border-2 border-cyan-400/50 shadow-[0_0_40px_rgba(6,182,212,0.25)]"
            />
            <p className="text-center text-xs text-zinc-400">
              Point your camera at the QR Code in Harmonic Desktop → <strong>Mobile Sync</strong>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
