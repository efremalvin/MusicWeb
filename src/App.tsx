import React, { Suspense, useEffect, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { Upload } from "lucide-react";
import { useHarmonicStore } from "./store/useHarmonicStore";
import { applyCollabThemeToDocument } from "./styles/themes";
import { artworkToUrl, isTauriEnv } from "./lib/api";
import { extractArtworkColors } from "./lib/colorExtract";
import { TitleBar } from "./components/TitleBar";
import { Sidebar } from "./components/Sidebar";
import { PlayerBar } from "./components/PlayerBar";
import { NowPlayingRail } from "./components/NowPlayingRail";
import { SignalPathPopover } from "./components/SignalPathPopover";
import { ImmersivePlayerModal } from "./components/ImmersivePlayerModal";
import { ContextMenu } from "./components/ContextMenu";
import { DiscoverPage } from "./pages/DiscoverPage";
import { ExplorePage } from "./pages/ExplorePage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { HistoryPage } from "./pages/HistoryPage";
import { YtSearchPage } from "./pages/YtSearchPage";
import { LibraryPage } from "./pages/LibraryPage";
import { PlaylistsPage } from "./pages/PlaylistsPage";
import { RadioPage } from "./pages/RadioPage";
import { LosslessSourcesPage } from "./pages/LosslessSourcesPage";
import { InlineLyricsPage } from "./pages/InlineLyricsPage";
import { cloudSync } from "./lib/cloudSync";

const AudioTuningPage = React.lazy(() =>
  import("./pages/AudioTuningPage").then((m) => ({ default: m.AudioTuningPage }))
);
const ThemesPage = React.lazy(() =>
  import("./pages/ThemesPage").then((m) => ({ default: m.ThemesPage }))
);
const WrappedPage = React.lazy(() =>
  import("./pages/WrappedPage").then((m) => ({ default: m.WrappedPage }))
);
const MobileSyncPage = React.lazy(() =>
  import("./pages/MobileSyncPage").then((m) => ({ default: m.MobileSyncPage }))
);
const SettingsPage = React.lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

export const App: React.FC = () => {
  const {
    init,
    activeTab,
    activeTheme,
    colorSchemeMode,
    appSettings,
    currentTrack,
    currentYtTrack,
    setAdaptiveAccent,
    toast,
    showToast,
    immersiveOpen,
    setImmersiveOpen,
    setRightPanelOpen,
    togglePlayPause,
    nextTrack,
    prevTrack,
    toggleMute,
    importFiles,
  } = useHarmonicStore();

  const [dragHover, setDragHover] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    init();
    cloudSync.startIfConfigured();
  }, [init]);

  // Responsive layout: auto-collapse right rail below 1200px to avoid horizontal overflow
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 1200) {
      setRightPanelOpen(false);
    }
    let wasNarrow = window.innerWidth < 1200;
    const onResize = () => {
      const isNarrow = window.innerWidth < 1200;
      if (isNarrow && !wasNarrow) {
        setRightPanelOpen(false);
      }
      wasNarrow = isNarrow;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [setRightPanelOpen]);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  // Listen to OS color-scheme changes when mode is "auto" (Modern Web Guidance)
  useEffect(() => {
    if (colorSchemeMode !== "auto" || typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyCollabThemeToDocument(activeTheme, "auto");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [colorSchemeMode, activeTheme]);

  // Adaptive album artwork accent extraction
  const currentArtUrl =
    currentYtTrack?.thumbnail_url || artworkToUrl(currentTrack?.artwork_path) || null;
  useEffect(() => {
    if (!appSettings.adaptiveArtworkColors || !currentArtUrl) {
      setAdaptiveAccent(null);
      return;
    }
    let cancelled = false;
    extractArtworkColors(currentArtUrl).then((colors) => {
      if (!cancelled) setAdaptiveAccent(colors);
    });
    return () => {
      cancelled = true;
    };
  }, [appSettings.adaptiveArtworkColors, currentArtUrl, setAdaptiveAccent]);

  // Global Keyboard Shortcuts + Native WebView2 UI Zoom (Ctrl +/-/0 & Ctrl+Wheel)
  // Uses Tauri's native setZoom() so 100vw x 100vh flex layout ALWAYS fills the entire window!
  useEffect(() => {
    const savedZoom = Number(localStorage.getItem("vx_ui_zoom") || "100");
    let currentZoom = Number.isFinite(savedZoom) ? Math.max(75, Math.min(135, savedZoom)) : 100;
    const applyZoom = (next: number, announce = true) => {
      currentZoom = Math.max(75, Math.min(135, Math.round(next)));
      localStorage.setItem("vx_ui_zoom", String(currentZoom));
      if (isTauriEnv()) {
        getCurrentWebview()
          .setZoom(currentZoom / 100)
          .catch(() => {});
      } else {
        document.documentElement.style.fontSize = `${(16 * currentZoom) / 100}px`;
      }
      if (announce) showToast(`UI Zoom: ${currentZoom}%`);
    };
    if (currentZoom !== 100) applyZoom(currentZoom, false);

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      applyZoom(currentZoom + (e.deltaY < 0 ? 5 : -5));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && (e.key === "=" || e.key === "+" || e.code === "NumpadAdd")) {
        e.preventDefault();
        applyZoom(currentZoom + 5);
        return;
      }
      if (e.ctrlKey && (e.key === "-" || e.code === "NumpadSubtract")) {
        e.preventDefault();
        applyZoom(currentZoom - 5);
        return;
      }
      if (e.ctrlKey && (e.key === "0" || e.code === "Numpad0")) {
        e.preventDefault();
        applyZoom(100);
        return;
      }

      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (inInput) return;

      if (e.code === "Space") {
        e.preventDefault();
        togglePlayPause();
      } else if (e.ctrlKey && e.key === "ArrowRight") {
        e.preventDefault();
        nextTrack();
      } else if (e.ctrlKey && e.key === "ArrowLeft") {
        e.preventDefault();
        prevTrack();
      } else if (e.key.toLowerCase() === "m") {
        toggleMute();
      } else if (e.key.toLowerCase() === "l") {
        setImmersiveOpen(!immersiveOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", onWheel);
    };
  }, [immersiveOpen, setImmersiveOpen, togglePlayPause, nextTrack, prevTrack, toggleMute, showToast]);

  // Native Tauri Drag & Drop for Local Audio Files & Folders
  useEffect(() => {
    if (!isTauriEnv()) return;
    let unlisten: (() => void) | null = null;
    getCurrentWebview()
      .onDragDropEvent((event) => {
        if (event.payload.type === "over") {
          setDragHover(true);
        } else if (event.payload.type === "leave") {
          setDragHover(false);
        } else if (event.payload.type === "drop") {
          setDragHover(false);
          if (event.payload.paths.length > 0) {
            importFiles(event.payload.paths);
          }
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
  }, [importFiles]);

  const renderPage = () => {
    switch (activeTab) {
      case "discover":
        return <DiscoverPage />;
      case "explore":
        return <ExplorePage />;
      case "favorites":
        return <FavoritesPage />;
      case "history":
        return <HistoryPage />;
      case "ytsearch":
        return <YtSearchPage />;
      case "library":
        return <LibraryPage />;
      case "playlists":
        return <PlaylistsPage />;
      case "radio":
        return <RadioPage />;
      case "tuning":
        return (
          <Suspense fallback={<div className="p-6 text-xs text-muted">Loading Audio Studio...</div>}>
            <AudioTuningPage />
          </Suspense>
        );
      case "themes":
      case "collab":
      case "themestudio":
        return (
          <Suspense fallback={<div className="p-6 text-xs text-muted">Loading Themes...</div>}>
            <ThemesPage />
          </Suspense>
        );
      case "wrapped":
        return (
          <Suspense fallback={<div className="p-6 text-xs text-muted">Loading Wrapped...</div>}>
            <WrappedPage />
          </Suspense>
        );
      case "sources":
        return <LosslessSourcesPage />;
      case "sync":
        return (
          <Suspense fallback={<div className="p-6 text-xs text-muted">Loading Mobile Sync...</div>}>
            <MobileSyncPage />
          </Suspense>
        );
      case "lyrics":
        return <InlineLyricsPage />;
      case "settings":
        return (
          <Suspense fallback={<div className="p-6 text-xs text-muted">Loading Settings...</div>}>
            <SettingsPage />
          </Suspense>
        );
    }
  };

  const resolvedWallpaper = activeTheme.wallpaperUrl
    ? artworkToUrl(activeTheme.wallpaperUrl) ?? activeTheme.wallpaperUrl
    : null;

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden relative ${
        activeTheme.pattern === "cybergrid" ? "vx-cyber-grid" : ""
      }`}
      style={{ backgroundColor: "var(--vx-bg)" }}
    >
      {/* Optional Custom Theme Wallpaper Layer */}
      {resolvedWallpaper && (
        <div
          className="pointer-events-none fixed inset-0 bg-cover bg-center scale-105"
          style={{
            backgroundImage: `url(${resolvedWallpaper})`,
            opacity: activeTheme.wallpaperOpacity ?? 0.28,
            filter: `blur(${activeTheme.wallpaperBlur ?? 6}px)`,
          }}
        />
      )}
      {/* Dynamic Collab Theme Ambient Backdrop (paused/hidden during fullscreen/inline lyrics to save iGPU) */}
      {!immersiveOpen && activeTab !== "lyrics" && (
        <>
          <div
            className="pointer-events-none fixed -top-40 -left-40 w-[480px] h-[480px] rounded-full blur-[90px] opacity-20"
            style={{ background: "var(--vx-accent)" }}
          />
          <div
            className="pointer-events-none fixed -bottom-48 -right-40 w-[480px] h-[480px] rounded-full blur-[96px] opacity-16"
            style={{ background: "var(--vx-accent-2)" }}
          />
        </>
      )}

      <div
        className="flex-1 min-h-0 flex flex-col overflow-hidden vx-shell-depth"
        style={
          immersiveOpen && !appSettings.reduceMotion
            ? {
                transform: "scale(0.974) translate3d(0, -4px, 0)",
                opacity: 0.68,
                borderRadius: "16px",
              }
            : {
                transform: "scale(1) translate3d(0, 0, 0)",
                opacity: 1,
                borderRadius: "0px",
              }
        }
      >
        <TitleBar />

        <div className="flex-1 min-h-0 flex relative z-10 md:px-2 md:pb-2 md:gap-2">
          <Sidebar />
          <main
            ref={mainScrollRef}
            className="flex-1 min-w-0 h-full overflow-y-auto vx-scroll md:rounded-2xl vx-canvas-panel"
          >
            <div key={activeTab} className="vx-page-enter h-full">
              {renderPage()}
            </div>
          </main>
          <NowPlayingRail />
        </div>

        <PlayerBar />
      </div>

      {/* Modals & Overlays */}
      <SignalPathPopover />
      <ImmersivePlayerModal />
      <ContextMenu />

      {/* Drag & Drop Audio Import Overlay */}
      {dragHover && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-8 pointer-events-none">
          <div className="rounded-3xl p-12 border-2 border-dashed border-[var(--vx-accent-2)] bg-black/60 text-center space-y-3">
            <Upload className="w-12 h-12 text-[var(--vx-accent-2)] mx-auto animate-bounce" />
            <div className="font-display font-bold text-xl text-primary">
              Drop Lossless Audio Files or Folders
            </div>
            <p className="text-xs text-muted">
              Supports FLAC, WAV, ALAC, AIFF, MP3, AAC, OGG & OPUS
            </p>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-6 z-50 px-4 py-2.5 rounded-2xl vx-glass-strong text-xs font-medium text-primary shadow-2xl border border-border-strong"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

export default App;
