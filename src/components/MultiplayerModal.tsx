import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { getBikeSpec, getMapSpec, getRiderSpec } from '../data/catalog';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { PeerSessionStatus } from '../multiplayer/PeerRaceClient';
import type {
  BikeId,
  ChatMessage,
  FriendEntry,
  MapId,
  MultiplayerRole,
  RiderId,
} from '../types/game';

interface MultiplayerModalProps {
  sessionStatus: PeerSessionStatus;
  role: MultiplayerRole | null;
  roomCode: string;
  errorMessage: string | null;
  equippedMap: MapId;
  remoteLoadout: { bikeId: BikeId; riderId: RiderId; senderName?: string } | null;
  myFriendCode: string;
  myDisplayName: string;
  friends: FriendEntry[];
  chatMessages: ChatMessage[];
  onChangeDisplayName: (name: string) => void;
  onListenAsFriend: () => void;
  onConnectToFriend: (friendCode: string) => void;
  onAddFriend: (code: string, name: string) => void;
  onRemoveFriend: (code: string) => void;
  onSendChat: (text: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onHostStartRace: () => void;
  onClose: () => void;
}

export function MultiplayerModal({
  sessionStatus,
  role,
  roomCode,
  errorMessage,
  equippedMap,
  remoteLoadout,
  myFriendCode,
  myDisplayName,
  friends,
  chatMessages,
  onChangeDisplayName,
  onListenAsFriend,
  onConnectToFriend,
  onAddFriend,
  onRemoveFriend,
  onSendChat,
  onCreateRoom,
  onJoinRoom,
  onHostStartRace,
  onClose,
}: MultiplayerModalProps) {
  const isOnline = useOnlineStatus();
  const [tab, setTab] = useState<'friends' | 'create' | 'join'>('friends');
  const [joinCode, setJoinCode] = useState('');
  const [newFriendCode, setNewFriendCode] = useState('');
  const [newFriendName, setNewFriendName] = useState('');
  const [chatText, setChatText] = useState('');
  const [copiedFriend, setCopiedFriend] = useState(false);
  const [copiedRoom, setCopiedRoom] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const mapSpec = getMapSpec(equippedMap);
  const isConnected = sessionStatus === 'connected';
  const isWaiting = sessionStatus === 'waiting' || sessionStatus === 'creating';
  const isConnecting = sessionStatus === 'connecting';

  const handleCopyText = (val: string, kind: 'friend' | 'room') => {
    if (!val) return;
    try {
      void navigator.clipboard.writeText(val);
      if (kind === 'friend') {
        setCopiedFriend(true);
        window.setTimeout(() => setCopiedFriend(false), 1800);
      } else {
        setCopiedRoom(true);
        window.setTimeout(() => setCopiedRoom(false), 1800);
      }
    } catch {
      // Ignore clipboard error
    }
  };

  const handleAddFriendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newFriendCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4) return;
    onAddFriend(cleanCode, newFriendName.trim() || `صديق ${cleanCode}`);
    setNewFriendCode('');
    setNewFriendName('');
  };

  const handleSendChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || !isConnected) return;
    onSendChat(chatText);
    setChatText('');
    window.setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06080d]/92 p-3 sm:p-5">
      <div className="relative overflow-hidden flex flex-col w-full max-w-2xl max-h-full rounded-lg bg-[#0d1118] border border-white/15 shadow-2xl">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-red-600 via-slate-200 to-red-600"
        />

        {/* Header + Real Internet Connectivity Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#090c12] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-red-700/20 border border-red-500/40 text-red-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white leading-tight">
                الأصدقاء والدردشة والسباق عبر الإنترنت
              </h2>
              <div className="flex items-center gap-2 text-xs mt-0.5">
                {isOnline ? (
                  <span className="flex items-center gap-1 font-bold text-emerald-400">
                    <Wifi className="h-3.5 w-3.5" /> متصل بالإنترنت
                  </span>
                ) : (
                  <span className="flex items-center gap-1 font-bold text-red-400">
                    <WifiOff className="h-3.5 w-3.5" /> غير متصل بالإنترنت
                  </span>
                )}
                <span className="text-slate-600">·</span>
                <span className="text-slate-400">اتصال مباشر WebRTC P2P</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-2 border-b border-white/10 bg-[#0a0d14] px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'friends'
                ? 'bg-red-700 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            <span>الأصدقاء والدردشة</span>
          </button>

          <button
            type="button"
            disabled={isConnecting}
            onClick={() => setTab('create')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'create'
                ? 'bg-red-700 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>إنشاء غرفة سباق</span>
          </button>

          <button
            type="button"
            disabled={isWaiting}
            onClick={() => setTab('join')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'join'
                ? 'bg-red-700 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            <Link2 className="h-4 w-4" />
            <span>انضمام برمز غرفة</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'friends' && (
            <div className="space-y-4">
              {/* My Friend Card & Online Reception Toggle */}
              <div className="rounded-md bg-[#080b11] border border-white/12 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[160px]">
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      اسمك في الدردشة والسباق
                    </label>
                    <input
                      type="text"
                      value={myDisplayName}
                      maxLength={20}
                      onChange={(e) => onChangeDisplayName(e.target.value)}
                      className="w-full rounded-sm bg-slate-900 border border-white/15 px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-red-500"
                    />
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-slate-400 mb-1">
                      رمز الصداقة الخاص بك
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        dir="ltr"
                        className="font-mono-tech tabular-nums text-lg font-black tracking-[0.16em] text-amber-400 bg-slate-900 border border-white/10 rounded-sm px-2.5 py-1"
                      >
                        {myFriendCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(myFriendCode, 'friend')}
                        className="flex h-8 items-center gap-1 rounded-sm bg-slate-800 hover:bg-slate-700 border border-slate-600 px-2.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        {copiedFriend ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedFriend ? 'نُسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-[11px] text-slate-400">
                    فعّل استقبال الطلبات ليتمكن أصدقاؤك من الاتصال بك والدردشة مباشرة.
                  </span>
                  <button
                    type="button"
                    disabled={!isOnline || isWaiting || isConnected}
                    onClick={onListenAsFriend}
                    className="flex items-center gap-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-400 px-3 py-1.5 text-xs font-black text-white cursor-pointer"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>
                      {isWaiting && roomCode === myFriendCode
                        ? 'متاح لاستقبال الأصدقاء...'
                        : isConnected
                          ? 'متصل بصديق'
                          : 'تفعيل الاتصال المباشر'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Add Friend Form */}
              <form
                onSubmit={handleAddFriendSubmit}
                className="rounded-md bg-[#080b11] border border-white/12 p-3.5 space-y-2.5"
              >
                <div className="text-xs font-black text-white">
                  إضافة صديق جديد (Add Friend)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                  <input
                    type="text"
                    value={newFriendName}
                    onChange={(e) => setNewFriendName(e.target.value)}
                    placeholder="اسم الصديق (مثلاً: عمر)"
                    className="rounded-sm bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    maxLength={8}
                    value={newFriendCode}
                    onChange={(e) =>
                      setNewFriendCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                      )
                    }
                    placeholder="رمز الصديق (6 أحرف)"
                    className="rounded-sm bg-slate-900 border border-white/15 px-3 py-2 font-mono-tech text-xs font-bold tracking-widest text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="submit"
                    disabled={newFriendCode.trim().length < 4}
                    className="flex items-center justify-center gap-1.5 rounded-sm bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>إضافة</span>
                  </button>
                </div>
              </form>

              {/* Saved Friends List */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-300">
                  قائمة الأصدقاء المحفوظين ({friends.length})
                </div>
                {friends.length === 0 ? (
                  <div className="rounded-md bg-slate-900/60 border border-white/10 p-4 text-center text-xs text-slate-400">
                    لا يوجد أصدقاء مضافون بعد — أدخل رمز صديقك أعلاه لإضافته والتواصل معه عبر الإنترنت.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {friends.map((f) => (
                      <div
                        key={f.code}
                        className="flex items-center justify-between gap-2 rounded-md bg-slate-900 border border-white/10 px-3 py-2"
                      >
                        <div>
                          <div className="text-xs font-black text-white">
                            {f.name}
                          </div>
                          <div
                            dir="ltr"
                            className="font-mono-tech text-[11px] font-bold text-amber-400"
                          >
                            {f.code}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!isOnline || isConnecting}
                            onClick={() => onConnectToFriend(f.code)}
                            className="flex items-center gap-1 rounded-sm bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-1.5 text-[11px] font-black text-white cursor-pointer"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            <span>اتصال</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onRemoveFriend(f.code)}
                            aria-label="حذف الصديق"
                            className="flex h-7 w-7 items-center justify-center rounded-sm bg-slate-800 hover:bg-red-900/70 text-slate-400 hover:text-red-200 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'create' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-md bg-[#080b11] border border-white/10 px-4 py-2.5 text-xs">
                <span className="text-slate-400">الحلبة المختارة للسباق</span>
                <span className="font-bold text-white">{mapSpec.nameAr}</span>
              </div>

              {!roomCode || role !== 'host' ? (
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={onCreateRoom}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-5 py-3 text-sm font-black text-white shadow-lg transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>إنشاء رمز الغرفة</span>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-md bg-[#080b11] border border-white/15 p-4 text-center">
                    <div className="text-[11px] font-bold text-slate-400 mb-1.5">
                      شارك هذا الرمز مع صديقك
                    </div>
                    <div className="flex items-center justify-center gap-3">
                      <span
                        dir="ltr"
                        className="font-mono-tech tabular-nums text-3xl font-black tracking-[0.25em] text-amber-400"
                      >
                        {roomCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(roomCode, 'room')}
                        className="flex h-9 items-center gap-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        {copiedRoom ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>تم النسخ</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>نسخ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {!isConnected && (
                    <div className="flex items-center justify-center gap-2 rounded-md bg-slate-900 border border-white/10 py-3 text-xs font-bold text-slate-300">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                      <span>
                        {sessionStatus === 'creating'
                          ? 'جاري فتح الغرفة عبر الإنترنت...'
                          : 'بانتظار دخول صديقك...'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'join' && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="room-code-input"
                  className="block text-xs font-bold text-slate-300 mb-1.5"
                >
                  أدخل رمز الغرفة المكون من 5 أحرف أو أرقام
                </label>
                <div className="flex gap-2">
                  <input
                    id="room-code-input"
                    type="text"
                    dir="ltr"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                      )
                    }
                    placeholder="A7K9M"
                    className="flex-1 rounded-md bg-[#080b11] border border-white/20 px-4 py-3 text-center font-mono-tech text-xl font-black tracking-[0.22em] text-white placeholder:text-slate-600 focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="button"
                    disabled={!isOnline || isConnecting || joinCode.trim().length < 4}
                    onClick={() => onJoinRoom(joinCode)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 px-5 text-sm font-black text-white transition-colors cursor-pointer"
                  >
                    {isConnecting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Link2 className="h-4 w-4" />
                    )}
                    <span>دخول</span>
                  </button>
                </div>
              </div>

              {isConnecting && (
                <div className="flex items-center justify-center gap-2 rounded-md bg-slate-900 border border-white/10 py-3 text-xs font-bold text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                  <span>جاري الاتصال بصديقك ({roomCode})...</span>
                </div>
              )}
            </div>
          )}

          {/* Connected Session Panel: Live Friend Chat + Start Race */}
          {isConnected && (
            <div className="rounded-md bg-[#080b11] border border-emerald-500/40 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-black text-emerald-300">
                  متصل مع {remoteLoadout?.senderName || 'صديقك'} عبر الإنترنت
                </span>
                {remoteLoadout && (
                  <span className="text-slate-300">
                    {getBikeSpec(remoteLoadout.bikeId).nameAr} ·{' '}
                    {getRiderSpec(remoteLoadout.riderId).nameAr}
                  </span>
                )}
              </div>

              {/* Real P2P Friend Chat Window */}
              <div className="rounded-sm bg-[#0b1018] border border-white/10 p-2.5 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                  <MessageSquare className="h-3.5 w-3.5 text-amber-400" />
                  <span>الدردشة المباشرة (Chat with Friends)</span>
                </div>

                <div className="h-32 overflow-y-auto space-y-1.5 px-1">
                  {chatMessages.length === 0 ? (
                    <div className="text-[11px] text-slate-500 text-center py-8">
                      أرسل رسالة لبدء الدردشة المباشرة قبل أو أثناء التحدي...
                    </div>
                  ) : (
                    chatMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`flex flex-col ${
                          m.isSelf ? 'items-start' : 'items-end'
                        }`}
                      >
                        <div
                          className={`max-w-[85%] rounded-sm px-2.5 py-1.5 text-xs ${
                            m.isSelf
                              ? 'bg-red-800/80 text-white'
                              : 'bg-slate-800 text-slate-100'
                          }`}
                        >
                          <div className="text-[10px] font-bold text-amber-300 mb-0.5">
                            {m.senderName}
                          </div>
                          <div>{m.text}</div>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={handleSendChatSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="اكتب رسالتك هنا..."
                    className="flex-1 rounded-sm bg-slate-900 border border-white/15 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={!chatText.trim()}
                    className="flex items-center gap-1 rounded-sm bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 px-3 py-1.5 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>إرسال</span>
                  </button>
                </form>
              </div>

              {role === 'host' ? (
                <button
                  type="button"
                  onClick={onHostStartRace}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-red-700 hover:bg-red-600 px-5 py-2.5 text-sm font-black text-white shadow-lg transition-colors cursor-pointer"
                >
                  <Flag className="h-4 w-4" />
                  <span>ابدأ السباق الآن ({mapSpec.nameAr})</span>
                </button>
              ) : (
                <div className="text-center text-xs font-bold text-emerald-200 py-1">
                  بانتظار بدء السباق من طرف المضيف...
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-md bg-red-950/70 border border-red-500/50 px-3.5 py-2.5 text-xs font-bold text-red-200">
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
