import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Home, Shield, Trophy } from 'lucide-react';
import type {
  ClientGameState,
  ClientRoomState,
  ClientToServerMessage,
  PlayerProfile,
  RoomSettings,
  ServerToClientMessage,
} from './shared/mahjongTypes.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { LeaderboardView } from './components/LeaderboardView.tsx';
import { RulebookView } from './components/RulebookView.tsx';
import { MahjongTable } from './components/MahjongTable.tsx';
import { AdminPanelView } from './components/AdminPanelView.tsx';

export default function App() {
  // Token kept strictly in React memory (1 akun = 1 sesi perangkat aktif)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'lobby' | 'ranking' | 'rules' | 'admin'>('lobby');
  const [inQueue, setInQueue] = useState(false);
  const [queueSize, setQueueSize] = useState(0);
  const [room, setRoom] = useState<ClientRoomState | null>(null);
  const [game, setGame] = useState<ClientGameState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingRoomInviteRef = useRef<string | null>(
    new URLSearchParams(window.location.search).get('room')
  );

  const send = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  useEffect(() => {
    if (!authToken) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth:token', token: authToken } satisfies ClientToServerMessage));
      };

      ws.onmessage = (event) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerToClientMessage;
        } catch {
          return;
        }

        if (msg.type === 'auth:ok') {
          setProfile(msg.profile);
          setQueueSize(msg.queueSize);
          if (pendingRoomInviteRef.current) {
            const code = pendingRoomInviteRef.current;
            pendingRoomInviteRef.current = null;
            ws.send(JSON.stringify({ type: 'room:join', code } satisfies ClientToServerMessage));
          }
          return;
        }

        if (msg.type === 'auth:kicked') {
          disposed = true;
          setAuthNotice(msg.reason);
          setAuthToken(null);
          setProfile(null);
          setRoom(null);
          setGame(null);
          setInQueue(false);
          return;
        }

        if (msg.type === 'queue:update') {
          setInQueue(msg.inQueue);
          setQueueSize(msg.queueSize);
          return;
        }

        if (msg.type === 'room:state') {
          setRoom(msg.room);
          if (msg.room === null) {
            setGame(null);
          } else {
            setInQueue(false);
          }
          return;
        }

        if (msg.type === 'game:state') {
          setGame(msg.game);
          setInQueue(false);
          setErrorMsg(null);
          return;
        }

        if (msg.type === 'game:chat') {
          setGame((prev) => (prev ? { ...prev, chat: [...prev.chat, msg.message] } : prev));
          return;
        }

        if (msg.type === 'error') {
          setErrorMsg(msg.message);
          setTimeout(() => setErrorMsg(null), 5000);
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [authToken]);

  const handleAuthenticated = (token: string, prof: PlayerProfile) => {
    setAuthNotice(null);
    setAuthToken(token);
    setProfile(prof);
    setActiveTab(prof.isAdmin ? 'admin' : 'lobby');
  };

  const handleUpdateDisplayName = async (newName: string) => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/profile/name', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ name: newName }),
      });
      if (res.ok) {
        const data = (await res.json()) as { profile?: PlayerProfile };
        if (data.profile) setProfile(data.profile);
      }
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setProfile(null);
    setRoom(null);
    setGame(null);
    setInQueue(false);
    setActiveTab('lobby');
  };

  const handleLeaveMatch = () => {
    send({ type: 'room:leave' });
    setGame(null);
    setRoom(null);
    setActiveTab('lobby');
  };

  if (!authToken || !profile) {
    return (
      <AuthGate
        inviteCode={pendingRoomInviteRef.current}
        noticeMsg={authNotice}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#0E1311] text-[#F5F2EB] flex flex-col">
      {/* 3-Zone Top Bar (Compact 56px on mobile, 64px on desktop) */}
      <header className="h-14 sm:h-16 border-b border-white/10 bg-[#0E1311]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              if (!game) setActiveTab('lobby');
            }}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#FAF6EE] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sesara Mahjong
          </button>

          {!game && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('lobby')}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  activeTab === 'lobby'
                    ? 'text-[#D4A853] border-b border-[#D4A853]'
                    : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                }`}
              >
                Lobby
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ranking')}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  activeTab === 'ranking'
                    ? 'text-[#D4A853] border-b border-[#D4A853]'
                    : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                }`}
              >
                Klasemen
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('rules')}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                  activeTab === 'rules'
                    ? 'text-[#D4A853] border-b border-[#D4A853]'
                    : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                }`}
              >
                Panduan
              </button>
              {profile.isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('admin')}
                  className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                    activeTab === 'admin'
                      ? 'text-[#D4A853] border-b border-[#D4A853]'
                      : 'text-[#B8B2A6] hover:text-[#FAF6EE]'
                  }`}
                >
                  Admin
                </button>
              )}
            </nav>
          )}

          <div className="shrink-0">
            {game ? (
              <span className="text-xs font-mono text-[#D4A853] whitespace-nowrap">
                {game.isHubDisplay ? `Meja Pusat · ${game.code}` : `Meja ${game.code}`}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('lobby');
                  if (!room) {
                    if (inQueue) send({ type: 'queue:leave' });
                    else send({ type: 'queue:join' });
                  }
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E1B765] text-[#111714] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {inQueue ? `Batal (${queueSize}/4)` : 'Main Ranked'}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 ${!game ? 'pb-16 md:pb-0' : ''}`}>
        {game ? (
          <MahjongTable
            game={game}
            onDiscard={(tileId, declareRiichi) =>
              send({ type: 'game:discard', tileId, declareRiichi })
            }
            onSelfAction={(action, tileCode) =>
              send({ type: 'game:self_action', action, tileCode })
            }
            onCall={(action, chiTileIds) =>
              send({ type: 'game:call', action, chiTileIds })
            }
            onReadyNext={() => send({ type: 'game:ready_next' })}
            onSendChat={(text) => send({ type: 'game:chat', text })}
            onLeaveMatch={handleLeaveMatch}
          />
        ) : activeTab === 'lobby' ? (
          <LobbyView
            profile={profile}
            inQueue={inQueue}
            queueSize={queueSize}
            room={room}
            errorMsg={errorMsg}
            onJoinQueue={() => send({ type: 'queue:join' })}
            onLeaveQueue={() => send({ type: 'queue:leave' })}
            onCreateRoom={(settings: Partial<RoomSettings>, asHub?: boolean) =>
              send({ type: 'room:create', settings, asHub })
            }
            onJoinRoom={(code: string) => send({ type: 'room:join', code })}
            onLeaveRoom={() => send({ type: 'room:leave' })}
            onAddBot={() => send({ type: 'room:add_bot' })}
            onRemoveBot={(seatIndex: number) => send({ type: 'room:remove_bot', seatIndex })}
            onUpdateSettings={(settings: Partial<RoomSettings>) =>
              send({ type: 'room:update_settings', settings })
            }
            onStartRoom={() => send({ type: 'room:start' })}
            onNavigate={(tab) => setActiveTab(tab)}
          />
        ) : activeTab === 'ranking' ? (
          <LeaderboardView
            profile={profile}
            onUpdateProfile={handleUpdateDisplayName}
            onLogout={handleLogout}
          />
        ) : activeTab === 'admin' && profile.isAdmin ? (
          <AdminPanelView authToken={authToken} currentProfile={profile} />
        ) : (
          <RulebookView />
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Tab Bar (Only outside active match; compact 56px height) */}
      {!game && (
        <nav
          className={`md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0E1311]/95 backdrop-blur-md border-t border-white/10 grid ${
            profile.isAdmin ? 'grid-cols-4' : 'grid-cols-3'
          } items-center`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('lobby')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'lobby' ? 'text-[#D4A853]' : 'text-[#8E887C]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Lobby</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ranking')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'ranking' ? 'text-[#D4A853]' : 'text-[#8E887C]'
            }`}
          >
            <Trophy className="w-5 h-5" />
            <span>Klasemen</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'rules' ? 'text-[#D4A853]' : 'text-[#8E887C]'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>Panduan</span>
          </button>
          {profile.isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
                activeTab === 'admin' ? 'text-[#D4A853]' : 'text-[#8E887C]'
              }`}
            >
              <Shield className="w-5 h-5" />
              <span>Admin</span>
            </button>
          )}
        </nav>
      )}
    </div>
  );
}
