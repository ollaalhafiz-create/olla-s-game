import Peer, { type DataConnection } from 'peerjs';
import type {
  BikeId,
  ChatMessage,
  MapId,
  MultiplayerRole,
  RemoteRacerState,
  RiderId,
} from '../types/game';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_PREFIX = 'apexpro-gp-';
const FRIEND_PREFIX = 'apexpro-friend-';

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
      senderName?: string;
      senderCode?: string;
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
    }
  | {
      type: 'chat';
      id: string;
      senderCode: string;
      senderName: string;
      text: string;
      timestamp: number;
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
    senderName?: string;
    senderCode?: string;
  }) => void;
  onRaceStart: (payload: {
    mapId: MapId;
    hostBikeId: BikeId;
    hostRiderId: RiderId;
  }) => void;
  onRemoteState: (state: RemoteRacerState) => void;
  onRemoteRestart: (mapId: MapId) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onPeerDisconnected: () => void;
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export interface LocalLoadoutPayload {
  bikeId: BikeId;
  riderId: RiderId;
  mapId: MapId;
  senderName?: string;
  senderCode?: string;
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

  public createRoom(localLoadout: LocalLoadoutPayload): void {
    this.cleanupConnectionOnly();
    this.role = 'host';
    const code = generateRoomCode();
    this.roomCode = code;
    this.callbacks.onStatusChange('creating', code);

    try {
      const peer = new Peer(`${ROOM_PREFIX}${code}`, { debug: 0 });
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
            : 'تعذر الاتصال بخادم الإنترنت. تحقق من اتصالك بالشبكة.';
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

  public listenOnFriendCode(
    friendCode: string,
    localLoadout: LocalLoadoutPayload
  ): void {
    const clean = friendCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) return;
    this.cleanupConnectionOnly();
    this.role = 'host';
    this.roomCode = clean;
    this.callbacks.onStatusChange('creating', clean);

    try {
      const peer = new Peer(`${FRIEND_PREFIX}${clean}`, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        if (this.disposed) return;
        this.callbacks.onStatusChange('waiting', clean);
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
            ? 'رمز الصداقة متصل بالفعل من نافذة أخرى.'
            : 'تعذر فتح الاتصال المباشر بالإنترنت.';
        this.callbacks.onStatusChange('error', clean, msg);
      });
    } catch {
      this.callbacks.onStatusChange(
        'error',
        clean,
        'تعذر تهيئة الاتصال المباشر عبر المتصفح.'
      );
    }
  }

  public joinRoom(rawCode: string, localLoadout: LocalLoadoutPayload): void {
    this.connectWithPrefix(ROOM_PREFIX, rawCode, localLoadout);
  }

  public connectToFriend(
    friendCode: string,
    localLoadout: LocalLoadoutPayload
  ): void {
    this.connectWithPrefix(FRIEND_PREFIX, friendCode, localLoadout);
  }

  private connectWithPrefix(
    prefix: string,
    rawCode: string,
    localLoadout: LocalLoadoutPayload
  ): void {
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) {
      this.callbacks.onStatusChange(
        'error',
        cleanCode,
        'يرجى إدخال الرمز الصحيح (4 أحرف أو أرقام على الأقل).'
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
          'انتهت مهلة الاتصال. تأكد أن صديقك متصل حالياً داخل اللعبة.'
        );
        this.cleanupConnectionOnly();
      }, 14000);

      peer.on('open', () => {
        if (this.disposed) return;
        const conn = peer.connect(`${prefix}${cleanCode}`, {
          reliable: true,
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
            ? 'الصديق غير متصل حالياً أو لم يفتح استقبال الدعوات.'
            : 'تعذر الاتصال بالصديق عبر الشبكة.';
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
    localLoadout: LocalLoadoutPayload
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
        senderName: localLoadout.senderName,
        senderCode: localLoadout.senderCode,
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
          senderName: msg.senderName,
          senderCode: msg.senderCode,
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
      } else if (msg.type === 'chat') {
        this.callbacks.onChatMessage({
          id: msg.id,
          senderCode: msg.senderCode,
          senderName: msg.senderName,
          text: msg.text,
          timestamp: msg.timestamp,
          isSelf: false,
        });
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

  public sendChat(
    text: string,
    senderCode: string,
    senderName: string
  ): ChatMessage | null {
    const clean = text.trim();
    if (!clean || !this.isConnected()) return null;
    const msgObj = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderCode,
      senderName,
      text: clean.slice(0, 280),
      timestamp: Date.now(),
    };
    this.send({ type: 'chat', ...msgObj });
    return { ...msgObj, isSelf: true };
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
