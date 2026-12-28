import React, { useState } from "react";
import { Headphones, Camera, CameraOff, Orbit } from "lucide-react";
import { useHarmonicStore } from "../../store/useHarmonicStore";
import { SpatialProfile } from "../../types";

const SPATIAL_PROFILES: {
  id: SpatialProfile;
  title: string;
  subtitle: string;
  tag: string;
}[] = [
  { id: "off", title: "Direct Stereo", subtitle: "Unprocessed L/R imaging", tag: "PURE" },
  {
    id: "dolby_resonance",
    title: "Dolby Resonance",
    subtitle: "Wide phase-coherent stage with elevated air & early reflections",
    tag: "SIGNATURE",
  },
  {
    id: "virtual712",
    title: "Virtual 7.1.2 Room",
    subtitle: "Multi-tap surround & height channels mapped over headphones",
    tag: "7.1.2",
  },
  {
    id: "dirac_studio",
    title: "Dirac / Studio Crossfeed",
    subtitle: "BS2B natural speaker-in-room acoustic crossfeed (zero fatigue)",
    tag: "STUDIO",
  },
  {
    id: "concert_hall",
    title: "Concert Hall",
    subtitle: "Expansive lush acoustic hall tail for orchestral & live sets",
    tag: "HALL",
  },
  {
    id: "cinema",
    title: "Cinema Theater",
    subtitle: "Deep front-wall ambience with spacious surround width",
    tag: "CINEMA",
  },
];

interface SpatialPanelProps {
  camActive: boolean;
  onToggleCam: () => void;
}

export const SpatialPanel: React.FC<SpatialPanelProps> = ({ camActive, onToggleCam }) => {
  const { dsp, updateDsp } = useHarmonicStore();
  const [draggingPad, setDraggingPad] = useState(false);

  const handlePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    updateDsp({
      bit_perfect: false,
      spatial_pad_enabled: true,
      orbit_enabled: false,
      listener_x: Number(Math.max(-1, Math.min(1, nx)).toFixed(2)),
      listener_y: Number(Math.max(-1, Math.min(1, ny)).toFixed(2)),
    });
  };

  return (
    <div
      className={`space-y-6 ${dsp.bit_perfect ? "opacity-45 pointer-events-none" : ""}`}
    >
      {/* Spatial Profile Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {SPATIAL_PROFILES.map((sp) => {
          const active = dsp.spatial_profile === sp.id;
          return (
            <button
              key={sp.id}
              onClick={() => updateDsp({ spatial_profile: sp.id, bit_perfect: false })}
              className={`rounded-2xl p-4 text-left vx-glass transition cursor-pointer ${
                active ? "ring-2 ring-[var(--vx-accent-2)] bg-surface-2" : "vx-hover"
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-bold text-primary">{sp.title}</span>
                <span className="text-xs font-mono-tech px-2 py-0.5 rounded bg-surface-3 text-info font-semibold">
                  {sp.tag}
                </span>
              </div>
              <p className="text-xs text-muted leading-relaxed">{sp.subtitle}</p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Interactive 3D Soundstage Pad */}
        <div className="lg:col-span-5 rounded-3xl p-5 vx-glass space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-primary">3D Soundstage Positioning</h3>
              <p className="text-xs text-muted">
                Drag sound orb around your head (ITD + ILD binaural engine)
              </p>
            </div>
            <button
              onClick={() =>
                updateDsp({ spatial_pad_enabled: !dsp.spatial_pad_enabled })
              }
              className={`px-2.5 py-1 rounded-lg text-xs font-mono-tech font-bold border cursor-pointer ${
                dsp.spatial_pad_enabled
                  ? "vx-badge-info"
                  : "bg-surface-3 border-border-strong text-muted"
              }`}
            >
              {dsp.spatial_pad_enabled ? "3D PAD ON" : "OFF"}
            </button>
          </div>

          <div
            onPointerDown={(e) => {
              setDraggingPad(true);
              handlePadPointer(e);
            }}
            onPointerMove={(e) => {
              if (draggingPad) handlePadPointer(e);
            }}
            onPointerUp={() => setDraggingPad(false)}
            onPointerLeave={() => setDraggingPad(false)}
            className="relative aspect-square max-h-64 mx-auto rounded-full vx-input cursor-crosshair overflow-hidden touch-none"
          >
            {/* Concentric Stage Rings */}
            <div className="absolute inset-8 rounded-full border border-dashed border-border-strong pointer-events-none" />
            <div className="absolute inset-16 rounded-full border border-dashed border-border-strong pointer-events-none" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-surface-3 pointer-events-none" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-surface-3 pointer-events-none" />

            {/* Listener Head at Center */}
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-surface-3 border border-border-strong flex items-center justify-center pointer-events-none">
              <Headphones className="w-5 h-5 text-primary" />
            </div>

            {/* Draggable Virtual Audio Source Orb */}
            <div
              className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full shadow-xl border-2 border-white pointer-events-none transition-transform"
              style={{
                left: `${((dsp.listener_x + 1) / 2) * 100}%`,
                top: `${((1 - dsp.listener_y) / 2) * 100}%`,
                background: "linear-gradient(135deg, var(--vx-accent), var(--vx-accent-2))",
                boxShadow: "0 0 22px var(--vx-accent)",
              }}
            />
          </div>
        </div>

        {/* Room Depth, 8D Orbit & Opt-in Desktop Head-Tracking */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-3xl p-5 vx-glass space-y-4">
            <h3 className="text-sm font-bold text-primary">Room Acoustics &amp; 8D Orbit</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Virtual Room Size</span>
                  <span className="font-mono-tech text-primary">
                    {Math.round(dsp.spatial_room_size * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Virtual Room Size"
                  aria-valuetext={`${Math.round(dsp.spatial_room_size * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={dsp.spatial_room_size}
                  onChange={(e) =>
                    updateDsp({ spatial_room_size: parseFloat(e.target.value) })
                  }
                  className="w-full vx-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Spatial Depth / Ambience</span>
                  <span className="font-mono-tech text-primary">
                    {Math.round(dsp.spatial_depth * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Spatial Depth / Ambience"
                  aria-valuetext={`${Math.round(dsp.spatial_depth * 100)}%`}
                  min={0}
                  max={1}
                  step={0.02}
                  value={dsp.spatial_depth}
                  onChange={(e) => updateDsp({ spatial_depth: parseFloat(e.target.value) })}
                  className="w-full vx-slider"
                />
              </div>
            </div>

            {/* 8D Orbit */}
            <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Orbit className={`w-5 h-5 text-accent-2 ${dsp.orbit_enabled ? "animate-spin" : ""}`} />
                <div>
                  <div className="text-xs font-bold text-primary">8D Orbit Auto-Rotation</div>
                  <div className="text-xs text-muted">
                    Continuously orbits the stereo stage 360° around your head
                  </div>
                </div>
              </div>
              <button
                onClick={() => updateDsp({ orbit_enabled: !dsp.orbit_enabled })}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  dsp.orbit_enabled
                    ? "vx-badge-accent"
                    : "bg-surface-3 border-border-strong text-muted"
                }`}
              >
                {dsp.orbit_enabled ? "ORBIT ACTIVE" : "Enable Orbit"}
              </button>
            </div>
            {dsp.orbit_enabled && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted">Orbit Speed</span>
                  <span className="font-mono-tech text-accent-2">
                    {dsp.orbit_speed_hz.toFixed(2)} Hz
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="8D Orbit Speed"
                  aria-valuetext={`${dsp.orbit_speed_hz.toFixed(2)} Hz`}
                  min={0.05}
                  max={0.8}
                  step={0.01}
                  value={dsp.orbit_speed_hz}
                  onChange={(e) => updateDsp({ orbit_speed_hz: parseFloat(e.target.value) })}
                  className="w-full vx-slider"
                />
              </div>
            )}
          </div>

          {/* Opt-in Private Webcam Head Tracking */}
          <div className="rounded-3xl p-5 vx-glass space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-primary flex items-center gap-2">
                  {camActive ? (
                    <Camera className="w-4 h-4 text-success" />
                  ) : (
                    <CameraOff className="w-4 h-4 text-muted" />
                  )}
                  Dynamic Head-Tracking (Opt-In Webcam)
                </h3>
                <p className="text-xs text-muted">
                  100% local on-device yaw tracking anchors the virtual stage as you turn your head
                </p>
              </div>
              <button
                onClick={onToggleCam}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  camActive
                    ? "vx-badge-success"
                    : "bg-surface-3 border-border-strong text-muted hover:bg-surface-3"
                }`}
              >
                {camActive ? "Stop Camera" : "Start Webcam Track"}
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted">Head Yaw Angle (Manual / Live)</span>
                <span className="font-mono-tech text-info">
                  {dsp.head_yaw_deg.toFixed(0)}°
                </span>
              </div>
              <input
                type="range"
                aria-label="Head Yaw Angle"
                aria-valuetext={`${dsp.head_yaw_deg.toFixed(0)} degrees`}
                min={-75}
                max={75}
                step={1}
                value={dsp.head_yaw_deg}
                onChange={(e) =>
                  updateDsp({
                    head_tracking_enabled: Math.abs(parseFloat(e.target.value)) > 0.5 || camActive,
                    head_yaw_deg: parseFloat(e.target.value),
                  })
                }
                className="w-full vx-slider"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
