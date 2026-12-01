/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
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
  ChatMessage,
  ControlsLayout,
  CrashDetails,
  FriendEntry,
  GameStatus,
  GraphicsQuality,
  InputState,
  MapId,
  MultiplayerRole,
  PlayerProgress,
  RaceFinishDetails,
  RiderId,
  TelemetryData,
  WeatherMode,
} from './types/game';
import {
  loadControlsLayout,
  saveControlsLayout,
} from './utils/controlsStorage';
import {
  loadFriendsList,
  loadSocialProfile,
  saveFriendsList,
  saveSocialProfile,
} from './utils/friendsStorage';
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
  onPenaltyZone: false,
  onShortcut: false,
  flipCount: 0,
  weather: 'clear',
  gripPct: 100,
  visibilityPct: 100,
  penaltyLevel: 1,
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
  const [forceLandscape, setForceLandscape] = useState(false);

  // Friends, Profile & Real-Time Chat state
  const [socialProfile, setSocialProfile] = useState(() => loadSocialProfile());
  const socialProfileRef = useRef(socialProfile);
  const [friends, setFriends] = useState<FriendEntry[]>(() => loadFriendsList());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Multiplayer session state
  const [peerStatus, setPeerStatus] = useState<PeerSessionStatus>('idle');
  const [peerRole, setPeerRole] = useState<MultiplayerRole | null>(null);
  const [peerRoomCode, setPeerRoomCode] = useState('');
  const [peerError, setPeerError] = useState<string | null>(null);
  const [remoteLoadout, setRemoteLoadout] = useState<{
    bikeId: BikeId;
    riderId: RiderId;
    senderName?: string;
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
    socialProfileRef.current = socialProfile;
    saveSocialProfile(socialProfile);
  }, [socialProfile]);

  useEffect(() => {
    saveFriendsList(friends);
  }, [friends]);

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
    engineRef.current?.setWeatherMode(progress.weatherMode);
  }, [progress.weatherMode]);

  useEffect(() => {
    const checkOrientation = () => {
      const isPortrait = window.innerHeight > window.innerWidth;
      const isMobileOrTouch =
        window.matchMedia('(pointer: coarse)').matches ||
        /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 768;
      setForceLandscape(isPortrait && isMobileOrTouch);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const requestNativeLandscape = useCallback(async () => {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!document.fullscreenElement) {
        if (typeof docEl.requestFullscreen === 'function') {
          await docEl.requestFullscreen().catch(() => {});
        } else if (typeof docEl.webkitRequestFullscreen === 'function') {
          await docEl.webkitRequestFullscreen().catch(() => {});
        }
      }
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      if (orient && typeof orient.lock === 'function') {
        await orient.lock('landscape').catch(() => {});
      }
    } catch {
      // Orientation lock unavailable on iOS/iframe; forceLandscape CSS handles it seamlessly
    }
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
    void requestNativeLandscape();
  }, [requestNativeLandscape]);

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
        setRemoteLoadout({
          bikeId: info.bikeId,
          riderId: info.riderId,
          senderName: info.senderName,
        });
      },
      onRaceStart: ({ mapId, hostBikeId, hostRiderId }) => {
        const engine = engineRef.current;
        if (!engine) return;
        const p = progressRef.current;
        multiplayerMapRef.current = mapId;
        engine.setMultiplayerSession(true, 'guest', hostBikeId, hostRiderId);
        engine.setLoadout(p.equippedBike, p.equippedRider, mapId);
        setRemoteLoadout((prev) => ({
          bikeId: hostBikeId,
          riderId: hostRiderId,
          senderName: prev?.senderName,
        }));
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
      onChatMessage: (msg) => {
        setChatMessages((prev) => [...prev.slice(-49), msg]);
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

  // Initialize Three.js WebGL Engine once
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
        weatherMode: init.weatherMode,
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
    setChatMessages([]);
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

  const handleChangeQuality = useCallback((graphicsQuality: GraphicsQuality) => {
    setProgress((prev) => ({
      ...prev,
      graphicsQuality,
    }));
  }, []);

  const handleChangeWeatherMode = useCallback((weatherMode: WeatherMode) => {
    setProgress((prev) => ({
      ...prev,
      weatherMode,
    }));
  }, []);

  const buildLocalPayload = () => ({
    bikeId: progressRef.current.equippedBike,
    riderId: progressRef.current.equippedRider,
    mapId: progressRef.current.equippedMap,
    senderName: socialProfileRef.current.displayName,
    senderCode: socialProfileRef.current.friendCode,
  });

  const handleCreateRoom = useCallback(() => {
    setPeerRole('host');
    setPeerError(null);
    setRemoteLoadout(null);
    setChatMessages([]);
    peerClientRef.current?.createRoom(buildLocalPayload());
  }, []);

  const handleJoinRoom = useCallback((code: string) => {
    setPeerRole('guest');
    setPeerError(null);
    setRemoteLoadout(null);
    setChatMessages([]);
    peerClientRef.current?.joinRoom(code, buildLocalPayload());
  }, []);

  const handleListenAsFriend = useCallback(() => {
    setPeerRole('host');
    setPeerError(null);
    setRemoteLoadout(null);
    setChatMessages([]);
    peerClientRef.current?.listenOnFriendCode(
      socialProfileRef.current.friendCode,
      buildLocalPayload()
    );
  }, []);

  const handleConnectToFriend = useCallback((friendCode: string) => {
    setPeerRole('guest');
    setPeerError(null);
    setRemoteLoadout(null);
    setChatMessages([]);
    peerClientRef.current?.connectToFriend(friendCode, buildLocalPayload());
  }, []);

  const handleAddFriend = useCallback((code: string, name: string) => {
    if (code === socialProfileRef.current.friendCode) return;
    setFriends((prev) => {
      if (prev.some((f) => f.code === code)) return prev;
      return [{ code, name, addedAt: Date.now() }, ...prev];
    });
  }, []);

  const handleRemoveFriend = useCallback((code: string) => {
    setFriends((prev) => prev.filter((f) => f.code !== code));
  }, []);

  const handleSendChat = useCallback((text: string) => {
    const client = peerClientRef.current;
    if (!client) return;
    const sent = client.sendChat(
      text,
      socialProfileRef.current.friendCode,
      socialProfileRef.current.displayName
    );
    if (sent) {
      setChatMessages((prev) => [...prev.slice(-49), sent]);
    }
  }, []);

  const handleHostStartRace = useCallback(() => {
    const client = peerClientRef.current;
    const engine = engineRef.current;
    if (!client || !engine || !client.isConnected()) return;
    const p = progressRef.current;
    const guestBike = remoteLoadout?.bikeId ?? 'bike_viper';
    const guestRider = remoteLoadout?.riderId ?? 'rider_amin';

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
    <div
      className={`overflow-hidden bg-[#0b111a] ${
        forceLandscape
          ? 'force-landscape-viewport'
          : 'relative w-full h-full'
      }`}
    >
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {status === 'title' && !modalBlocking && (
        <TitleScreen
          progress={progress}
          onStart={handleStartSoloRace}
          onOpenMultiplayer={() => setMultiplayerOpen(true)}
          onOpenGarage={() => setGarageOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCustomize={() => setCustomizing(true)}
          onRequestLandscape={() => void requestNativeLandscape()}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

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

      {status === 'crashed' && crashDetails && !modalBlocking && (
        <CrashModal
          crash={crashDetails}
          onRestart={handleRestart}
          onOpenGarage={() => setGarageOpen(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {status === 'finished' && finishDetails && !modalBlocking && (
        <RaceFinishModal
          result={finishDetails}
          totalCoins={progress.coins}
          onRestart={handleRestart}
          onOpenGarage={() => setGarageOpen(true)}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {garageOpen && !customizing && (
        <GarageModal
          progress={progress}
          onBuyOrEquipBike={handleBuyOrEquipBike}
          onBuyOrEquipRider={handleBuyOrEquipRider}
          onBuyOrEquipMap={handleBuyOrEquipMap}
          onClose={() => setGarageOpen(false)}
        />
      )}

      {settingsOpen && !customizing && (
        <SettingsModal
          graphicsQuality={progress.graphicsQuality}
          weatherMode={progress.weatherMode}
          muted={muted}
          onChangeQuality={handleChangeQuality}
          onChangeWeatherMode={handleChangeWeatherMode}
          onToggleMute={handleToggleMute}
          onOpenCustomize={() => setCustomizing(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {multiplayerOpen && !customizing && (
        <MultiplayerModal
          sessionStatus={peerStatus}
          role={peerRole}
          roomCode={peerRoomCode}
          errorMessage={peerError}
          equippedMap={progress.equippedMap}
          remoteLoadout={remoteLoadout}
          myFriendCode={socialProfile.friendCode}
          myDisplayName={socialProfile.displayName}
          friends={friends}
          chatMessages={chatMessages}
          onChangeDisplayName={(name) =>
            setSocialProfile((prev) => ({
              ...prev,
              displayName: name.slice(0, 20),
            }))
          }
          onListenAsFriend={handleListenAsFriend}
          onConnectToFriend={handleConnectToFriend}
          onAddFriend={handleAddFriend}
          onRemoveFriend={handleRemoveFriend}
          onSendChat={handleSendChat}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onHostStartRace={handleHostStartRace}
          onClose={handleCloseMultiplayerModal}
        />
      )}

      {customizing && (
        <ControlsCustomizerModal
          initialLayout={controlsLayout}
          forceLandscape={forceLandscape}
          onSave={handleSaveLayout}
          onCancel={() => setCustomizing(false)}
        />
      )}
    </div>
  );
}
