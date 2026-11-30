import Peer, { type DataConnection } from 'peerjs';
import type {
  BikeId,
  MapId,
  MultiplayerRole,
  RemoteRacerState,
  RiderId,
} from '../types/game';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'apexpro-gp-';

export type PeerSessionStatus =
  | 'idle'
  | 'creating'
  | 'waiting'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'error';

export type PeerMessage =
  | {
      type: 'hello';
      bikeId: BikeId;
      riderId: RiderId;
      mapId?: MapId;
    }
  | {
      type: 'start';
      mapId: MapId;
      hostBikeId: BikeId;
      hostRiderId: RiderId;
    }
  | {
      type: 'state';
      state: RemoteRacerState;
    }
  | {
      type: 'restart';
      mapId: MapId;
    };

export interface PeerRaceCallbacks {
  onStatusChange: (
    status: PeerSessionStatus,
    roomCode?: string,
    errorAr?: string
  ) => void;
  onPeerHello: (info: {
    bikeId: BikeId;
    riderId: RiderId;
    mapId?: MapId;
  }) => void;
  onRaceStart: (payload: {
    mapId: MapId;
    hostBikeId: BikeId;
    hostRiderId: RiderId;
  }) => void;
  onRemoteState: (state: RemoteRacerState) => void;
  onRemoteRestart: (mapId: MapId) => void;
  onPeerDisconnected: () => void;
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export class PeerRaceClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: PeerRaceCallbacks;
  private role: MultiplayerRole | null = null;
  private roomCode = '';
  private connectTimeoutId: number | null = null;
  private disposed = false;

  constructor(callbacks: PeerRaceCallbacks) {
    this.callbacks = callbacks;
  }

  public getRole(): MultiplayerRole | null {
    return this.role;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public isConnected(): boolean {
    return Boolean(this.conn && this.conn.open);
  }

  public createRoom(localLoadout: {
    bikeId: BikeId;
    riderId: RiderId;
    mapId: MapId;
  }): void {
    this.cleanupConnectionOnly();
    this.role = 'host';
    const code = generateRoomCode();
    this.roomCode = code;
    this.callbacks.onStatusChange('creating', code);

    try {
      const peer = new Peer(`${PEER_PREFIX}${code}`, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        if (this.disposed) return;
        this.callbacks.onStatusChange('waiting', code);
      });

      peer.on('connection', (incoming) => {
        if (this.disposed) {
          incoming.close();
          return;
        }
        if (this.conn && this.conn.open) {
          incoming.close();
          return;
        }
        this.bindConnection(incoming, localLoadout);
      });

      peer.on('error', (err) => {
        if (this.disposed) return;
        const msg =
          err.type === 'unavailable-id'
            ? 'الرمز مستخدم بالفعل، جرب إنشاء غرفة جديدة.'
            : 'تعذر الاتصال بخادم الغرف. تحقق من الإنترنت.';
        this.callbacks.onStatusChange('error', code, msg);
      });
    } catch {
      this.callbacks.onStatusChange(
        'error',
        code,
        'تعذر تهيئة اتصال WebRTC على هذا المتصفح.'
      );
    }
  }

  public joinRoom(
    rawCode: string,
    localLoadout: { bikeId: BikeId; riderId: RiderId; mapId: MapId }
  ): void {
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      this.callbacks.onStatusChange(
        'error',
        cleanCode,
        'يرجى إدخال رمز الغرفة الصحيح (5 أحرف أو أرقام).'
      );
      return;
    }

    this.cleanupConnectionOnly();
    this.role = 'guest';
    this.roomCode = cleanCode;
    this.callbacks.onStatusChange('connecting', cleanCode);

    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      this.connectTimeoutId = window.setTimeout(() => {
        if (this.disposed || this.isConnected()) return;
        this.callbacks.onStatusChange(
          'error',
          cleanCode,
          'انتهت مهلة الاتصال بالصديق. تأكد من صحة الرمز.'
        );
        this.cleanupConnectionOnly();
      }, 14000);

      peer.on('open', () => {
        if (this.disposed) return;
        const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, {
          reliable: false,
        });
        this.bindConnection(conn, localLoadout);
      });

      peer.on('error', (err) => {
        if (this.disposed) return;
        if (this.connectTimeoutId !== null) {
          clearTimeout(this.connectTimeoutId);
          this.connectTimeoutId = null;
        }
        const msg =
          err.type === 'peer-unavailable'
            ? 'الغرفة غير موجودة أو لم يفتحها المضيف بعد.'
            : 'تعذر الاتصال بالمضيف. تحقق من الشبكة.';
        this.callbacks.onStatusChange('error', cleanCode, msg);
      });
    } catch {
      this.callbacks.onStatusChange(
        'error',
        cleanCode,
        'تعذر تهيئة اتصال WebRTC.'
      );
    }
  }

  private bindConnection(
    conn: DataConnection,
    localLoadout: { bikeId: BikeId; riderId: RiderId; mapId: MapId }
  ): void {
    this.conn = conn;

    conn.on('open', () => {
      if (this.disposed) return;
      if (this.connectTimeoutId !== null) {
        clearTimeout(this.connectTimeoutId);
        this.connectTimeoutId = null;
      }
      this.callbacks.onStatusChange('connected', this.roomCode);
      this.send({
        type: 'hello',
        bikeId: localLoadout.bikeId,
        riderId: localLoadout.riderId,
        mapId: this.role === 'host' ? localLoadout.mapId : undefined,
      });
    });

    conn.on('data', (raw) => {
      if (this.disposed || !raw || typeof raw !== 'object') return;
      const msg = raw as PeerMessage;
      if (msg.type === 'hello') {
        this.callbacks.onPeerHello({
          bikeId: msg.bikeId,
          riderId: msg.riderId,
          mapId: msg.mapId,
        });
      } else if (msg.type === 'start') {
        this.callbacks.onRaceStart({
          mapId: msg.mapId,
          hostBikeId: msg.hostBikeId,
          hostRiderId: msg.hostRiderId,
        });
      } else if (msg.type === 'state') {
        this.callbacks.onRemoteState(msg.state);
      } else if (msg.type === 'restart') {
        this.callbacks.onRemoteRestart(msg.mapId);
      }
    });

    conn.on('close', () => {
      if (this.disposed) return;
      this.conn = null;
      this.callbacks.onStatusChange('disconnected', this.roomCode);
      this.callbacks.onPeerDisconnected();
    });

    conn.on('error', () => {
      if (this.disposed) return;
      this.callbacks.onStatusChange(
        'error',
        this.roomCode,
        'انقطع الاتصال باللاعب الآخر.'
      );
      this.callbacks.onPeerDisconnected();
    });
  }

  public send(msg: PeerMessage): void {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Ignore transient channel errors
      }
    }
  }

  public sendRaceStart(payload: {
    mapId: MapId;
    hostBikeId: BikeId;
    hostRiderId: RiderId;
  }): void {
    this.send({ type: 'start', ...payload });
  }

  public sendState(state: RemoteRacerState): void {
    this.send({ type: 'state', state });
  }

  public sendRestart(mapId: MapId): void {
    this.send({ type: 'restart', mapId });
  }

  private cleanupConnectionOnly(): void {
    if (this.connectTimeoutId !== null) {
      clearTimeout(this.connectTimeoutId);
      this.connectTimeoutId = null;
    }
    try {
      this.conn?.close();
    } catch {
      // Ignore
    }
    this.conn = null;
    try {
      this.peer?.destroy();
    } catch {
      // Ignore
    }
    this.peer = null;
  }

  public closeRoom(): void {
    this.cleanupConnectionOnly();
    this.role = null;
    this.roomCode = '';
    if (!this.disposed) {
      this.callbacks.onStatusChange('idle');
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.cleanupConnectionOnly();
  }
}
