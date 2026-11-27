import { useState, useEffect, useCallback } from 'react';
import {
  MessageCircle,
  Users,
  Settings as SettingsIcon,
  ShieldCheck,
  Bell,
  LogOut,
  Plus,
  Search,
  Archive,
  BellOff,
  ArrowUpRight,
  Sparkles,
  WifiOff,
  ChevronDown,
  CheckCheck,
  X,
} from 'lucide-react';
import { api, post, chatName, chatAvatar, time, date } from './lib/api';
import { useWorkspace } from './hooks/useWorkspace';
import { Brand, Avatar, IconButton, Empty, Loading, Modal } from './components/UI';
import ChatPanel from './components/ChatPanel';
import {
  CreateConversation,
  ProfileDialog,
  ReportDialog,
  DetailsDialog,
  SearchDialog,
} from './components/Dialogs';
import Auth from './pages/Auth';
import Contacts from './pages/Contacts';
import Settings from './pages/Settings';
import Moderation from './pages/Moderation';
export default function App() {
  const [user, setUser] = useState(null),
    [sessionId, setSessionId] = useState(null),
    [policy, setPolicy] = useState({ maxFileMB: 10, deleteMinutes: 15 }),
    [loading, setLoading] = useState(true),
    [notices, setNotices] = useState([]);
  const toast = useCallback((text, error = false) => {
    const id = crypto.randomUUID();
    setNotices((ns) => [...ns.slice(-2), { id, text, error }]);
    setTimeout(() => setNotices((ns) => ns.filter((n) => n.id !== id)), 5500);
  }, []);
  const expired = useCallback(() => setUser(null), []);
  const loadMe = useCallback(async () => {
    try {
      const r = await api('/auth/me');
      setUser(r.user);
      setSessionId(r.sessionId);
      setPolicy(r.policy);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    loadMe();
    window.addEventListener('session-expired', expired);
    return () => window.removeEventListener('session-expired', expired);
  }, [loadMe, expired]);
  const onLogin = async (u) => {
    setUser(u);
    await loadMe();
  };
  return (
    <>
      {loading ? (
        <div className="app-loading">
          <Brand />
          <Loading />
        </div>
      ) : user ? (
        <Workspace
          key={user.id}
          user={user}
          sessionId={sessionId}
          policy={policy}
          onUser={setUser}
          onRefreshUser={loadMe}
          onExpired={expired}
          toast={toast}
        />
      ) : (
        <Auth onLogin={onLogin} />
      )}
      <div className="toast-stack" aria-live="polite">
        {notices.map((n) => (
          <div className={`toast ${n.error ? 'bad' : ''}`} key={n.id}>
            <span>{n.text}</span>
            <button
              aria-label="Tutup notifikasi"
              onClick={() => setNotices((ns) => ns.filter((x) => x.id !== n.id))}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
function Workspace({ user, sessionId, policy, onUser, onRefreshUser, onExpired, toast }) {
  const ws = useWorkspace(user, onExpired, toast);
  const [page, setPage] = useState('chats'),
    [activeId, setActiveId] = useState(null),
    [filter, setFilter] = useState('all'),
    [q, setQ] = useState(''),
    [dialog, setDialog] = useState(null),
    [person, setPerson] = useState(null),
    [jump, setJump] = useState(null),
    [mobileOpen, setMobileOpen] = useState(false);
  const active = ws.conversations.find((c) => c.id === activeId),
    unreadNotifications = ws.notifications.filter((n) => !n.readAt).length;
  useEffect(() => {
    if (!ws.socket) return;
    ws.socket.on('profile:changed', onRefreshUser);
    return () => ws.socket.off('profile:changed', onRefreshUser);
  }, [ws.socket, onRefreshUser]);
  useEffect(() => {
    if (!ws.loading && activeId && !active) {
      setActiveId(null);
      setMobileOpen(false);
    }
  }, [active, activeId, ws.loading]);
  async function startChat(uid) {
    try {
      const c = await post('/conversations', { type: 'private', userId: uid });
      await ws.reloadConversations();
      setActiveId(c.id);
      setPage('chats');
      setMobileOpen(true);
    } catch (e) {
      toast(e.message, true);
    }
  }
  async function logout() {
    try {
      await post('/auth/logout');
      onExpired();
    } catch (e) {
      toast(e.message, true);
    }
  }
  const closeDialog = useCallback(() => setDialog(null), []),
    jumpDone = useCallback(() => setJump(null), []);
  const profile = (p) => {
    setPerson(p);
    setDialog('profile');
  };
  const selectChat = (c) => {
    setActiveId(c.id);
    setPage('chats');
    setMobileOpen(true);
  };
  const visible = ws.conversations.filter(
    (c) =>
      (filter === 'archived' ? c.settings.archived : !c.settings.archived) &&
      (filter !== 'unread' || c.unread > 0) &&
      chatName(c, user.id).toLowerCase().includes(q.toLowerCase()),
  );
  const totalUnread = ws.conversations.reduce((sum, c) => sum + c.unread, 0);
  return (
    <div className="app-shell">
      <aside className="nav-rail">
        <Brand small />
        <nav>
          {[
            ['chats', MessageCircle, 'Pesan', totalUnread],
            [
              'contacts',
              Users,
              'Teman',
              ws.contacts.filter((c) => c.incoming && c.status === 'pending').length,
            ],
            ['notifications', Bell, 'Notifikasi', unreadNotifications],
          ].map(([key, Icon, label, count]) => (
            <button
              key={key}
              className={`rail-button ${page === key ? 'active' : ''}`}
              aria-label={label}
              title={label}
              onClick={() => {
                if (key === 'notifications') setDialog('notifications');
                else setPage(key);
              }}
            >
              <Icon size={23} />
              {count > 0 && <i>{count > 99 ? '99+' : count}</i>}
              <small>{label}</small>
            </button>
          ))}
          {user.role === 'admin' && (
            <button
              className={`rail-button ${page === 'moderation' ? 'active' : ''}`}
              title="Moderasi"
              aria-label="Moderasi"
              onClick={() => setPage('moderation')}
            >
              <ShieldCheck size={23} />
              <small>Moderasi</small>
            </button>
          )}
        </nav>
        <div className="rail-bottom">
          <button
            className={`rail-button ${page === 'settings' ? 'active' : ''}`}
            title="Pengaturan"
            aria-label="Pengaturan"
            onClick={() => setPage('settings')}
          >
            <SettingsIcon size={23} />
            <small>Pengaturan</small>
          </button>
          <button
            className="rail-profile"
            aria-label="Profil saya"
            onClick={() => setPage('settings')}
          >
            <Avatar name={user.displayName} id={user.avatarId} size="tiny" />
          </button>
          <IconButton label="Keluar" onClick={logout}>
            <LogOut size={19} />
          </IconButton>
        </div>
      </aside>
      <main
        className={`workspace ${page === 'chats' ? 'chat-workspace' : ''} ${mobileOpen ? 'mobile-chat-open' : ''}`}
      >
        <div className={`connection-banner ${ws.connected ? 'connected' : ''}`}>
          {ws.connected ? (
            <>
              <i />
              Terhubung secara real-time
            </>
          ) : (
            <>
              <WifiOff size={14} />
              Koneksi terputus. Mencoba menyambung dan menyinkronkan pesan…
            </>
          )}
        </div>
        {user.notice && <div className="account-notice">Pemberitahuan akun: {user.notice}</div>}
        {page === 'chats' ? (
          <div className="chat-layout">
            <aside className="conversation-sidebar">
              <header className="sidebar-header">
                <span className="eyebrow">LET’S KEEP IN TOUCH</span>
                <div>
                  <h1>
                    Pesan<span>.</span>
                  </h1>
                  <IconButton label="Percakapan baru" onClick={() => setDialog('create')}>
                    <Plus size={22} />
                  </IconButton>
                </div>
              </header>
              <div className="sidebar-search">
                <Search size={17} />
                <input
                  aria-label="Cari percakapan"
                  placeholder="Cari percakapan…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
                <span>⌕</span>
              </div>
              <div className="conversation-tabs">
                {[
                  ['all', 'Semua'],
                  ['unread', 'Belum dibaca'],
                  ['archived', 'Arsip'],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    className={filter === v ? 'active' : ''}
                    onClick={() => setFilter(v)}
                  >
                    {label}
                    {v === 'unread' && totalUnread > 0 && <i>{totalUnread}</i>}
                  </button>
                ))}
              </div>
              <div className="conversation-list">
                {ws.loading ? (
                  <Loading />
                ) : (
                  visible.map((c) => {
                    const other = c.members.find((m) => m.userId !== user.id)?.user;
                    return (
                      <button
                        key={c.id}
                        className={`conversation-item ${activeId === c.id ? 'selected' : ''}`}
                        onClick={() => selectChat(c)}
                      >
                        <Avatar
                          name={chatName(c, user.id)}
                          id={chatAvatar(c, user.id)}
                          group={c.type === 'group'}
                          online={c.type === 'private' && other?.online}
                        />
                        <span className="conversation-copy">
                          <span className="conversation-top">
                            <b>{chatName(c, user.id)}</b>
                            <time>{time(c.lastMessageAt)}</time>
                          </span>
                          <span className="conversation-bottom">
                            <span>
                              {c.settings.muted && <BellOff size={12} />}{' '}
                              {c.lastMessage?.senderId === user.id && 'Anda: '}
                              {c.lastMessage?.deletedAt
                                ? 'Pesan telah dihapus'
                                : c.lastMessage?.text ||
                                  (c.lastMessage?.attachments?.length
                                    ? '📎 Lampiran'
                                    : 'Mulai percakapan')}
                            </span>
                            {c.unread > 0 && <i>{c.unread}</i>}
                          </span>
                        </span>
                      </button>
                    );
                  })
                )}
                {!ws.loading && !visible.length && (
                  <Empty
                    title={
                      filter === 'archived'
                        ? 'Arsip masih kosong'
                        : filter === 'unread'
                          ? 'Semua sudah terbaca'
                          : 'Percakapan pertama Anda'
                    }
                  >
                    {filter === 'all'
                      ? 'Tekan + untuk mengirim pesan atau membuat grup.'
                      : 'Percakapan akan muncul di sini.'}
                  </Empty>
                )}
              </div>
              <div className="sidebar-footer">
                <Avatar name={user.displayName} id={user.avatarId} size="tiny" />
                <span>
                  <b>{user.displayName}</b>
                  <small>
                    <i />
                    Tersedia untuk bercerita
                  </small>
                </span>
                <IconButton label="Buka pengaturan" onClick={() => setPage('settings')}>
                  <SettingsIcon size={17} />
                </IconButton>
              </div>
            </aside>
            {active ? (
              <ChatPanel
                key={active.id}
                conversation={active}
                user={user}
                socket={ws.socket}
                sync={ws.sync}
                toast={toast}
                policy={policy}
                onDetails={() => setDialog('details')}
                onBack={() => setMobileOpen(false)}
                onSearch={() => setDialog('search')}
                jump={jump}
                onJumpDone={jumpDone}
              />
            ) : (
              <section className="welcome-panel">
                <div className="welcome-orbit">
                  <span>
                    <MessageCircle size={49} />
                  </span>
                  <i className="orbit-one">
                    <Sparkles size={20} />
                  </i>
                  <i className="orbit-two">
                    <Users size={21} />
                  </i>
                  <i className="orbit-three">✦</i>
                </div>
                <span className="eyebrow">YOUR SPACE TO CONNECT</span>
                <h2>
                  Setiap koneksi dimulai
                  <br />
                  dari sebuah <em>halo.</em>
                </h2>
                <p>
                  Pilih percakapan di sebelah kiri atau mulai yang baru.
                  <br />
                  Orang-orang Anda hanya berjarak satu pesan.
                </p>
                <button className="primary" onClick={() => setDialog('create')}>
                  <Plus size={18} />
                  Mulai percakapan
                </button>
                <button className="text-button welcome-search" onClick={() => setDialog('search')}>
                  <Search size={16} />
                  Cari di seluruh riwayat
                </button>
                <div className="welcome-footer">
                  <ShieldCheck size={15} />
                  Privat untuk peserta. Dirancang untuk terhubung.
                </div>
              </section>
            )}
          </div>
        ) : page === 'contacts' ? (
          <Contacts
            contacts={ws.contacts}
            user={user}
            reload={ws.reloadContacts}
            onChat={startChat}
            onProfile={profile}
            toast={toast}
          />
        ) : page === 'settings' ? (
          <Settings
            user={user}
            sessionId={sessionId}
            onUser={onUser}
            onLogout={onExpired}
            toast={toast}
          />
        ) : (
          <Moderation toast={toast} />
        )}
      </main>
      {dialog === 'create' && (
        <CreateConversation
          onClose={closeDialog}
          contacts={ws.contacts}
          toast={toast}
          onCreate={async (c) => {
            await ws.reloadConversations();
            selectChat(c);
          }}
        />
      )}
      {dialog === 'profile' && person && (
        <ProfileDialog
          person={person}
          onClose={closeDialog}
          onChat={startChat}
          onReport={(p) => {
            setPerson(p);
            setDialog('report');
          }}
          toast={toast}
        />
      )}
      {dialog === 'report' && person && (
        <ReportDialog person={person} onClose={closeDialog} toast={toast} />
      )}
      {dialog === 'details' && active && (
        <DetailsDialog
          c={active}
          user={user}
          contacts={ws.contacts}
          onClose={closeDialog}
          toast={toast}
          reload={ws.reloadConversations}
          onProfile={profile}
        />
      )}
      {dialog === 'search' && (
        <SearchDialog
          conversationId={active?.id}
          onClose={closeDialog}
          toast={toast}
          onJump={(m) => {
            setActiveId(m.conversationId);
            setPage('chats');
            setMobileOpen(true);
            setJump(m);
          }}
        />
      )}
      {dialog === 'notifications' && (
        <Modal title="Notifikasi Anda" onClose={closeDialog}>
          <div className="section-title">
            <p className="muted">Kabar terbaru dari ruang Anda.</p>
            <button
              className="text-button"
              onClick={async () => {
                try {
                  await post('/notifications/read');
                  ws.reloadNotifications();
                } catch (e) {
                  toast(e.message, true);
                }
              }}
            >
              Tandai semua dibaca
            </button>
          </div>
          {ws.notifications.map((n) => (
            <button
              className={`notification-item ${!n.readAt ? 'unread' : ''}`}
              key={n.id}
              onClick={() => {
                if (n.conversationId) {
                  setActiveId(n.conversationId);
                  setPage('chats');
                  setMobileOpen(true);
                  closeDialog();
                } else if (n.type === 'friend') {
                  setPage('contacts');
                  closeDialog();
                }
              }}
            >
              <span className="notification-icon">
                <Bell size={18} />
              </span>
              <span>
                <b>{n.title}</b>
                <p>{n.body}</p>
                <small>{date(n.createdAt)}</small>
              </span>
            </button>
          ))}
          {!ws.notifications.length && (
            <Empty icon={Bell} title="Belum ada kabar baru">
              Notifikasi pesan dan koneksi akan muncul di sini.
            </Empty>
          )}
          {ws.notifications.length >= 50 && (
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await ws.loadMoreNotifications();
                } catch (e) {
                  toast(e.message, true);
                }
              }}
            >
              Muat notifikasi sebelumnya
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}
