import React, { useState } from "react";
import { QrCode, Smartphone, Cloud, ArrowRight, Radio } from "lucide-react";
import { QrScannerModal } from "../components/QrScannerModal";
import { useMobileStore } from "../store/useMobileStore";

export const PairingPage: React.FC = () => {
  const { pairWithPayload, showToast } = useMobileStore();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [relayUrl, setRelayUrl] = useState("https://");
  const [roomId, setRoomId] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [deviceName, setDeviceName] = useState("My Android Phone");
  const [busy, setBusy] = useState(false);

  const handleQrScanned = async (raw: string) => {
    setScannerOpen(false);
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== "voxtrona:") {
        showToast("Invalid QR code — scan from Voxtrona Desktop");
        return;
      }
      const url = parsed.searchParams.get("url") || "";
      const room = parsed.searchParams.get("room") || "";
      const code = parsed.searchParams.get("code") || "";
      if (!url || !code) {
        showToast("Incomplete QR payload");
        return;
      }
      setRelayUrl(url);
      setRoomId(room);
      setPairCode(code);
      setBusy(true);
      await pairWithPayload({ relayUrl: url, roomId: room, pairCode: code, deviceName });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not pair from QR");
    } finally {
      setBusy(false);
    }
  };

  const handleManualPair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relayUrl.trim() || !pairCode.trim()) {
      showToast("Enter Cloud Relay URL and 6-digit Pairing Code");
      return;
    }
    setBusy(true);
    try {
      await pairWithPayload({ relayUrl, roomId, pairCode, deviceName });
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Pairing failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full flex flex-col justify-center px-5 py-8 safe-pt safe-pb relative overflow-hidden">
      {/* Ambient glows */}
      <div className="pointer-events-none fixed -top-32 -left-24 w-72 h-72 rounded-full bg-violet-600/25 blur-[90px]" />
      <div className="pointer-events-none fixed -bottom-32 -right-24 w-72 h-72 rounded-full bg-cyan-500/20 blur-[90px]" />

      <div className="relative z-10 max-w-md w-full mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-violet-600 to-cyan-500 flex items-center justify-center shadow-[0_12px_36px_rgba(124,58,237,0.45)]">
            <Radio className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Voxtrona Mobile</h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Sync & control Voxtrona Desktop over any internet connection (4G/5G ↔ Wi-Fi)
          </p>
        </div>

        {/* Primary QR Scan CTA */}
        <button
          onClick={() => setScannerOpen(true)}
          disabled={busy}
          className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white font-semibold text-sm flex items-center justify-center gap-2.5 shadow-xl active:scale-[0.98] transition disabled:opacity-50"
        >
          <QrCode className="w-5 h-5" />
          {busy ? "Pairing..." : "Scan Desktop QR Code"}
        </button>

        <div className="flex items-center gap-3 text-[11px] text-zinc-500">
          <div className="flex-1 h-px bg-white/10" />
          <span>OR ENTER MANUAL CODE</span>
          <div className="flex-1 h-px bg-white/10" />
        </div>

        {/* Manual Pairing Form */}
        <form onSubmit={handleManualPair} className="rounded-2xl p-5 vx-glass border border-white/10 space-y-3.5">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-cyan-400" /> Cloud Relay URL
            </label>
            <input
              type="url"
              value={relayUrl}
              onChange={(e) => setRelayUrl(e.target.value)}
              placeholder="https://voxtrona-relay.onrender.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400">6-Digit Code</label>
              <input
                type="text"
                maxLength={8}
                value={pairCode}
                onChange={(e) => setPairCode(e.target.value.toUpperCase())}
                placeholder="AB12CD"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 font-mono text-sm font-bold tracking-widest text-white focus:outline-none focus:border-violet-400"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-zinc-400 flex items-center gap-1">
                <Smartphone className="w-3 h-3" /> Device Name
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="My Phone"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white focus:outline-none focus:border-violet-400"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 active:scale-[0.98] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
          >
            Connect & Pair <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      {scannerOpen && (
        <QrScannerModal onScanSuccess={handleQrScanned} onClose={() => setScannerOpen(false)} />
      )}
    </div>
  );
};
