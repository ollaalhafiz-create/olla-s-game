/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { ControlsCustomizerModal } from './components/ControlsCustomizerModal';
import { CrashModal } from './components/CrashModal';
import { GameHUD } from './components/GameHUD';
import { GarageModal } from './components/GarageModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { PauseModal } from './components/PauseModal';
import { RaceFinishModal } from './components/RaceFinishModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { TouchControls } from './components/TouchControls';
import { getBikeSpec, getMapSpec, getRiderSpec } from './data/catalog';
import { GameEngine } from './game/GameEngine';
import {
  PeerRaceClient,
  type PeerSessionStatus,
} from './multiplayer/PeerRaceClient';
import type {
  BikeId,
  BonusCoinEvent,
  ControlsLayout,
  CrashDetails,
  GameStatus,
  GraphicsQuality,
  InputState,
  MapId,
  MultiplayerRole,
  PlayerProgress,
  RaceFinishDetails,
  RiderId,
  TelemetryData,
} from './types/game';
import {
  loadControlsLayout,
  saveControlsLayout,
} from './utils/controlsStorage';
import { loadProgress, saveProgress } from './utils/progressStorage';

const INITIAL_TELEMETRY: TelemetryData = {
  speedKmh: 0,
  rpmNormalized: 0.12,
  gear: 1,
  raceTimeMs: 0,
  currentLapTimeMs: 0,
  bestLapMs: null,
  lap: 1,
  totalLaps: 2,
  position: 1,
  totalRacers: 4,
  leanAngleDeg: 0,
  airborne: false,
  onShoulder: false,
  trackProgress: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const peerClientRef = useRef<PeerRaceClient | null>(null);
  const bonusTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<GameStatus>('title');
  const statusRef = useRef<GameStatus>('title');

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const progressRef = useRef<PlayerProgress>(progress);

  const [telemetry, setTelemetry] = useState<TelemetryData>(INITIAL_TELEMETRY);
  const [crashDetails, setCrashDetails] = useState<CrashDetails | null>(null);
  const [finishDetails, setFinishDetails] = useState<RaceFinishDetails | null>(
    null
  );
  const [bonusToast, setBonusToast] = useState<BonusCoinEvent | null>(null);
  const [sessionBonusCoins, setSessionBonusCoins] = useState(0);

  const [muted, setMuted] = useState(false);
  const [controlsLayout, setControlsLayout] = useState<ControlsLayout>(() =>
    loadControlsLayout()
  );
  const [customizing, setCustomizing] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [isPortraitNarrow, setIsPortraitNarrow] = useState(false);

  // Multiplayer session state
  const [peerStatus, setPeerStatus] = useState<PeerSessionStatus>('idle');
  const [peerRole, setPeerRole] = useState<MultiplayerRole | null>(null);
  const [peerRoomCode, setPeerRoomCode] = useState('');
  const [peerError, setPeerError] = useState<string | null>(null);
  const [remoteLoadout, setRemoteLoadout] = useState<{
    bikeId: BikeId;
    riderId: RiderId;
  } | null>(null);
  const [multiplayerActive, setMultiplayerActive] = useState(false);
  const [multiplayerDisconnected, setMultiplayerDisconnected] = useState(false);
  const multiplayerActiveRef = useRef(false);
  const multiplayerMapRef = useRef<MapId>(progress.equippedMap);

  useEffect(() => {
    multiplayerActiveRef.current = multiplayerActive;
  }, [multiplayerActive]);

  useEffect(() => {
    statusRef.current = status;
    engineRef.current?.setStatus(status);
  }, [status]);

  useEffect(() => {
    progressRef.current = progress;
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const targetMap = multiplayerActiveRef.current
      ? multiplayerMapRef.current
      : progress.equippedMap;
    engine.setLoadout(
      progress.equippedBike,
      progress.equippedRider,
      targetMap
    );
  }, [progress.equippedBike, progress.equippedRider, progress.equippedMap]);

  useEffect(() => {
    engineRef.current?.setGraphicsQuality(progress.graphicsQuality);
  }, [progress.graphicsQuality]);

  useEffect(() => {
    const checkOrientation = () => {
      const portrait =
        window.innerHeight > window.innerWidth && window.innerWidth < 640;
      setIsPortraitNarrow(portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  const launchActiveRace = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.sound.unlock();
    engine.sound.triggerStartRev();
    engine.sound.triggerCrowdCheer(0.6);
    engine.restartRace();
    setCrashDetails(null);
    setFinishDetails(null);
    setBonusToast(null);
    setSessionBonusCoins(0);
    setGarageOpen(false);
    setSettingsOpen(false);
    setMultiplayerOpen(false);
    setStatus('playing');

    try {
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orient && typeof orient.lock === 'function') {
        void orient.lock('landscape').catch(() => {});
      }
    } catch {
      // Orientation lock unavailable on desktop/iOS
    }
  }, []);

  const handleStartSoloRace = useCallback(() => {
    peerClientRef.current?.closeRoom();
    setMultiplayerActive(false);
    setMultiplayerDisconnected(false);
    setRemoteLoadout(null);
    engineRef.current?.setMultiplayerSession(false, null);
    launchActiveRace();
  }, [launchActiveRace]);

  const handlePauseToggle = useCallback(() => {
    setStatus((prev) => {
      if (prev === 'playing') {
        engineRef.current?.clearInputs();
        return 'paused';
      }
      if (prev === 'paused') {
        return 'playing';
      }
      return prev;
    });
  }, []);

  // Initialize PeerJS WebRTC Client
  useEffect(() => {
    const client = new PeerRaceClient({
      onStatusChange: (nextStatus, code, err) => {
        setPeerStatus(nextStatus);
        if (code !== undefined) setPeerRoomCode(code);
        setPeerError(err ?? null);
      },
      onPeerHello: (info) => {
        setRemoteLoadout({ bikeId: info.bikeId, riderId: info.riderId });
      },
      onRaceStart: ({ mapId, hostBikeId, hostRiderId }) => {
        const engine = engineRef.current;
        if (!engine) return;
        const p = progressRef.current;
        multiplayerMapRef.current = mapId;
        engine.setMultiplayerSession(true, 'guest', hostBikeId, hostRiderId);
        engine.setLoadout(p.equippedBike, p.equippedRider, mapId);
        setRemoteLoadout({ bikeId: hostBikeId, riderId: hostRiderId });
        setMultiplayerActive(true);
        setMultiplayerDisconnected(false);
        launchActiveRace();
      },
      onRemoteState: (state) => {
        engineRef.current?.pushRemoteState(state);
      },
      onRemoteRestart: () => {
        if (multiplayerActiveRef.current) {
          launchActiveRace();
        }
      },
      onPeerDisconnected: () => {
        if (multiplayerActiveRef.current) {
          setMultiplayerDisconnected(true);
        }
      },
    });
    peerClientRef.current = client;

    return () => {
      client.dispose();
      peerClientRef.current = null;
    };
  }, [launchActiveRace]);

  // 20Hz Multiplayer State Sync Broadcast during active race
  useEffect(() => {
    if (!multiplayerActive) return;
    if (status !== 'playing' && status !== 'crashed' && status !== 'finished') {
      return;
    }

    const timer = window.setInterval(() => {
      const client = peerClientRef.current;
      const engine = engineRef.current;
      if (client && client.isConnected() && engine) {
        client.sendState(engine.getLocalNetworkState());
      }
    }, 50);

    return () => window.clearInterval(timer);
  }, [multiplayerActive, status]);

  // Initialize Three.js WebGL Engine once in isolated mount container
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const init = progressRef.current;
    const engine = new GameEngine(
      container,
      {
        onTelemetry: (data) => {
          setTelemetry(data);
        },
        onBonusCoins: (event) => {
          setProgress((prev) => ({
            ...prev,
            coins: prev.coins + event.coins,
          }));
          setSessionBonusCoins((prev) => prev + event.coins);
          setBonusToast(event);
          if (bonusTimerRef.current !== null) {
            clearTimeout(bonusTimerRef.current);
          }
          bonusTimerRef.current = window.setTimeout(() => {
            setBonusToast(null);
          }, 2200);
        },
        onCrash: (details) => {
          setCrashDetails(details);
          setStatus('crashed');
        },
        onRaceFinish: (details) => {
          setFinishDetails(details);
          setProgress((prev) => ({
            ...prev,
            coins: prev.coins + details.coinsEarned,
          }));
          setStatus('finished');
        },
        onPauseRequest: () => {
          if (statusRef.current === 'playing' || statusRef.current === 'paused') {
            handlePauseToggle();
          }
        },
        onStartShortcut: () => {
          if (statusRef.current === 'title') {
            handleStartSoloRace();
          }
        },
      },
      {
        bikeId: init.equippedBike,
        riderId: init.equippedRider,
        mapId: init.equippedMap,
        graphicsQuality: init.graphicsQuality,
      }
    );

    engineRef.current = engine;

    return () => {
      if (bonusTimerRef.current !== null) {
        clearTimeout(bonusTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, [handlePauseToggle, handleStartSoloRace]);

  const handleTouchInput = useCallback(
    (key: keyof InputState, pressed: boolean) => {
      engineRef.current?.sound.unlock();
      engineRef.current?.setTouchInput(key, pressed);
    },
    []
  );

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.sound.unlock();
    const next = !engine.sound.isMuted();
    engine.sound.setMuted(next);
    setMuted(next);
  }, []);

  const handleRestart = useCallback(() => {
    if (multiplayerActive && peerClientRef.current?.isConnected()) {
      peerClientRef.current.sendRestart(progressRef.current.equippedMap);
    }
    launchActiveRace();
  }, [launchActiveRace, multiplayerActive]);

  const handleExitToTitle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    peerClientRef.current?.closeRoom();
    setMultiplayerActive(false);
    setMultiplayerDisconnected(false);
    setRemoteLoadout(null);
    setPeerRole(null);
    engine.setMultiplayerSession(false, null);
    engine.setLoadout(
      progressRef.current.equippedBike,
      progressRef.current.equippedRider,
      progressRef.current.equippedMap
    );
    engine.restartRace();
    setCrashDetails(null);
    setFinishDetails(null);
    setBonusToast(null);
    setSessionBonusCoins(0);
    setGarageOpen(false);
    setSettingsOpen(false);
    setMultiplayerOpen(false);
    setStatus('title');
  }, []);

  const handleSaveLayout = useCallback((nextLayout: ControlsLayout) => {
    setControlsLayout(nextLayout);
    saveControlsLayout(nextLayout);
    setCustomizing(false);
  }, []);

  const handleChangeQuality = useCallback((quality: GraphicsQuality) => {
    setProgress((prev) => ({
      ...prev,
      graphicsQuality: quality,
    }));
  }, []);

  const handleCreateRoom = useCallback(() => {
    setPeerRole('host');
    setPeerError(null);
    setRemoteLoadout(null);
    peerClientRef.current?.createRoom({
      bikeId: progressRef.current.equippedBike,
      riderId: progressRef.current.equippedRider,
      mapId: progressRef.current.equippedMap,
    });
  }, []);

  const handleJoinRoom = useCallback((code: string) => {
    setPeerRole('guest');
    setPeerError(null);
    setRemoteLoadout(null);
    peerClientRef.current?.joinRoom(code, {
      bikeId: progressRef.current.equippedBike,
      riderId: progressRef.current.equippedRider,
      mapId: progressRef.current.equippedMap,
    });
  }, []);

  const handleHostStartRace = useCallback(() => {
    const client = peerClientRef.current;
    const engine = engineRef.current;
    if (!client || !engine || !client.isConnected()) return;
    const p = progressRef.current;
    const guestBike = remoteLoadout?.bikeId ?? 'bike_viper';
    const guestRider = remoteLoadout?.riderId ?? 'rider_cyber';

    client.sendRaceStart({
      mapId: p.equippedMap,
      hostBikeId: p.equippedBike,
      hostRiderId: p.equippedRider,
    });

    multiplayerMapRef.current = p.equippedMap;
    engine.setMultiplayerSession(true, 'host', guestBike, guestRider);
    setMultiplayerActive(true);
    setMultiplayerDisconnected(false);
    launchActiveRace();
  }, [launchActiveRace, remoteLoadout]);

  const handleCloseMultiplayerModal = useCallback(() => {
    if (!multiplayerActive) {
      peerClientRef.current?.closeRoom();
      setPeerRole(null);
      setPeerError(null);
      setRemoteLoadout(null);
    }
    setMultiplayerOpen(false);
  }, [multiplayerActive]);

  const handleBuyOrEquipBike = useCallback((id: BikeId) => {
    setProgress((prev) => {
      if (prev.unlockedBikes.includes(id)) {
        return { ...prev, equippedBike: id };
      }
      const spec = getBikeSpec(id);
      if (prev.coins < spec.price) return prev;
      return {
        ...prev,
        coins: prev.coins - spec.price,
        unlockedBikes: [...prev.unlockedBikes, id],
        equippedBike: id,
      };
    });
  }, []);

  const handleBuyOrEquipRider = useCallback((id: RiderId) => {
    setProgress((prev) => {
      if (prev.unlockedRiders.includes(id)) {
        return { ...prev, equippedRider: id };
      }
      const spec = getRiderSpec(id);
      if (prev.coins < spec.price) return prev;
      return {
        ...prev,
        coins: prev.coins - spec.price,
        unlockedRiders: [...prev.unlockedRiders, id],
        equippedRider: id,
      };
    });
  }, []);

  const handleBuyOrEquipMap = useCallback((id: MapId) => {
    let changed = false;
    setProgress((prev) => {
      if (prev.unlockedMaps.includes(id)) {
        if (prev.equippedMap !== id) changed = true;
        return { ...prev, equippedMap: id };
      }
      const spec = getMapSpec(id);
      if (prev.coins < spec.price) return prev;
      changed = true;
      return {
        ...prev,
        coins: prev.coins - spec.price,
        unlockedMaps: [...prev.unlockedMaps, id],
        equippedMap: id,
      };
    });
    if (changed && statusRef.current !== 'title') {
      setCrashDetails(null);
      setFinishDetails(null);
      setStatus('title');
    }
  }, []);

  const modalBlocking =
    customizing || garageOpen || settingsOpen || multiplayerOpen;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b111a]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Title Screen */}
      {status === 'title' && !modalBlocking && (
        <TitleScreen
          progress={progress}
          onStart={handleStartSoloRace}
          onOpenMultiplayer={() => setMultiplayerOpen(true)}
          onOpenGarage={() => setGarageOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCustomize={() => setCustomizing(true)}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Active Playing HUD & Customizable Multi-Touch Controls */}
      {status === 'playing' && !modalBlocking && (
        <>
          <GameHUD
            telemetry={telemetry}
            muted={muted}
            bonusToast={bonusToast}
            sessionBonusCoins={sessionBonusCoins}
            multiplayerDisconnected={multiplayerDisconnected}
            onToggleMute={handleToggleMute}
            onPause={handlePauseToggle}
          />
          <TouchControls
            layout={controlsLayout}
            onInputChange={handleTouchInput}
          />
        </>
      )}

      {/* Pause Modal */}
      {status === 'paused' && !modalBlocking && (
        <PauseModal
          onResume={() => setStatus('playing')}
          onRestart={handleRestart}
          onOpenGarage={() => setGarageOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCustomize={() => setCustomizing(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {/* Crash / Game Over Modal */}
      {status === 'crashed' && crashDetails && !modalBlocking && (
        <CrashModal
          crash={crashDetails}
          onRestart={handleRestart}
          onOpenGarage={() => setGarageOpen(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {/* Race Finish & Rewards Modal */}
      {status === 'finished' && finishDetails && !modalBlocking && (
        <RaceFinishModal
          result={finishDetails}
          totalCoins={progress.coins}
          onRestart={handleRestart}
          onOpenGarage={() => setGarageOpen(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {/* Shop & Garage Modal */}
      {garageOpen && !customizing && (
        <GarageModal
          progress={progress}
          onBuyOrEquipBike={handleBuyOrEquipBike}
          onBuyOrEquipRider={handleBuyOrEquipRider}
          onBuyOrEquipMap={handleBuyOrEquipMap}
          onClose={() => setGarageOpen(false)}
        />
      )}

      {/* Settings & Graphics Quality Modal */}
      {settingsOpen && !customizing && (
        <SettingsModal
          graphicsQuality={progress.graphicsQuality}
          muted={muted}
          onChangeQuality={handleChangeQuality}
          onToggleMute={handleToggleMute}
          onOpenCustomize={() => setCustomizing(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* 2-Player Multiplayer Lobby Modal */}
      {multiplayerOpen && !customizing && (
        <MultiplayerModal
          sessionStatus={peerStatus}
          role={peerRole}
          roomCode={peerRoomCode}
          errorMessage={peerError}
          equippedMap={progress.equippedMap}
          remoteLoadout={remoteLoadout}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onHostStartRace={handleHostStartRace}
          onClose={handleCloseMultiplayerModal}
        />
      )}

      {/* Interactive Touch Controls Customizer */}
      {customizing && (
        <ControlsCustomizerModal
          initialLayout={controlsLayout}
          onSave={handleSaveLayout}
          onCancel={() => setCustomizing(false)}
        />
      )}

      {/* Non-blocking Landscape Orientation Hint on Narrow Portrait Phones */}
      {isPortraitNarrow && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex items-center gap-2 rounded-md bg-amber-500/95 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-lg">
          <Smartphone className="h-4 w-4 rotate-90 shrink-0" />
          <span>يُنصح بتدوير الهاتف للوضع الأفقي (Landscape)</span>
        </div>
      )}
    </div>
  );
}
