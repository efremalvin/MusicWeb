import React from "react";
import { Cloud, Wifi, WifiOff, RefreshCw, LogOut, Monitor } from "lucide-react";
import { useMobileStore } from "../store/useMobileStore";

export const SettingsPage: React.FC = () => {
  const { creds, wsStatus, desktopOnline, connectWs, pullLibrarySnapshot, unpair, showToast } =
    useMobileStore();

  return (
    <div className="px-4 pt-3 pb-6 space-y-4 overflow-y-auto h-full">
      <h1 className="text-base font-bold text-white">Connection & Cloud Sync</h1>

      <div className="rounded-2xl p-4 vx-glass border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Cloud className="w-4 h-4 text-cyan-400" />
            Internet Relay Status
          </div>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
              wsStatus === "connected" ? "text-emerald-400" : "text-amber-400"
            }`}
          >
            {wsStatus === "connected" ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {wsStatus}
          </span>
        </div>

        <div className="space-y-1.5 text-xs text-zinc-400">
          <div className="flex justify-between gap-2">
            <span>Desktop</span>
            <span className="text-white font-medium flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-violet-400" />
              {creds?.desktopName} ({desktopOnline ? "Online" : "Offline"})
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Cloud Server</span>
            <span className="text-zinc-200 font-mono text-[11px] truncate max-w-[200px]">
              {creds?.relayUrl}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Room ID</span>
            <span className="text-zinc-200 font-mono text-[11px]">{creds?.roomId}</span>
          </div>
        </div>

        <div className="flex gap-2 pt-2">
          <button
            onClick={() => {
              connectWs();
              showToast("Reconnecting to Cloud Relay...");
            }}
            className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reconnect
          </button>
          <button
            onClick={() => pullLibrarySnapshot().then(() => showToast("Synced latest library"))}
            className="flex-1 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-500/30 text-xs font-semibold text-cyan-200"
          >
            Sync Now
          </button>
        </div>
      </div>

      <button
        onClick={() => unpair()}
        className="w-full py-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 active:scale-95 transition"
      >
        <LogOut className="w-4 h-4" /> Unpair & Scan New QR Code
      </button>
    </div>
  );
};
