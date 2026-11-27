import { useState } from 'react';
import {
  Search,
  UserPlus,
  MessageSquare,
  Check,
  X,
  Users,
  ArrowUpRight,
  UserMinus,
} from 'lucide-react';
import { api, post, patch } from '../lib/api';
import { Avatar, Empty, IconButton, ErrorBox } from '../components/UI';
export default function Contacts({ contacts, user, reload, onChat, onProfile, toast }) {
  const [tab, setTab] = useState('friends'),
    [q, setQ] = useState(''),
    [results, setResults] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const friends = contacts.filter((c) => c.status === 'accepted'),
    incoming = contacts.filter((c) => c.status === 'pending' && c.incoming),
    outgoing = contacts.filter((c) => c.status === 'pending' && !c.incoming);
  async function search(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setResults(await api(`/users/search?q=${encodeURIComponent(q)}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function action(path, body, method = post) {
    try {
      await method(path, body);
      await reload();
      toast('Pertemanan diperbarui.');
    } catch (e) {
      toast(e.message, true);
    }
  }
  const display = tab === 'friends' ? friends : tab === 'incoming' ? incoming : outgoing;
  return (
    <section className="page-panel">
      <header className="page-heading">
        <div>
          <span className="eyebrow">YOUR PEOPLE</span>
          <h1>
            Teman & koneksi<span>.</span>
          </h1>
          <p>Temukan orang Anda. Mulai cerita baru.</p>
        </div>
        <span className="stat-pill">
          <Users size={16} />
          {friends.length} teman
        </span>
      </header>
      <form className="people-search" onSubmit={search}>
        <Search size={20} />
        <input
          aria-label="Cari pengguna"
          placeholder="Cari nama atau username…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (!e.target.value) setResults(null);
          }}
          required
          maxLength={80}
        />
        <button className="primary" disabled={busy}>
          {busy ? 'Mencari…' : 'Cari pengguna'}
        </button>
      </form>
      <ErrorBox error={error} />
      {results !== null ? (
        <>
          <div className="section-title">
            <h3>Hasil pencarian</h3>
            <button
              className="text-button"
              onClick={() => {
                setResults(null);
                setQ('');
              }}
            >
              Kembali ke kontak
            </button>
          </div>
          <div className="people-grid">
            {results.map((u) => {
              const rel = contacts.find((c) => c.user?.id === u.id);
              return (
                <div className="person-card" key={u.id}>
                  <button className="person-profile" onClick={() => onProfile(u)}>
                    <Avatar name={u.displayName} id={u.avatarId} online={u.online} />
                    <span>
                      <b>{u.displayName}</b>
                      <small>@{u.username}</small>
                    </span>
                  </button>
                  <p>{u.bio || 'Belum ada bio.'}</p>
                  <div className="person-actions">
                    <button className="secondary" onClick={() => onChat(u.id)}>
                      <MessageSquare size={15} />
                      Pesan
                    </button>
                    <button
                      className="text-button"
                      disabled={!!rel}
                      onClick={() => action('/friends', { userId: u.id })}
                    >
                      <UserPlus size={16} />
                      {rel?.status === 'accepted' ? 'Berteman' : rel ? 'Menunggu' : 'Tambah teman'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {!results.length && (
            <Empty icon={Search} title="Pengguna tidak ditemukan">
              Coba nama lain. Akun dengan penemuan privat tidak muncul di sini.
            </Empty>
          )}
        </>
      ) : (
        <>
          <div className="tabs">
            <button className={tab === 'friends' ? 'active' : ''} onClick={() => setTab('friends')}>
              Semua teman <span>{friends.length}</span>
            </button>
            <button
              className={tab === 'incoming' ? 'active' : ''}
              onClick={() => setTab('incoming')}
            >
              Permintaan masuk <span>{incoming.length}</span>
            </button>
            <button
              className={tab === 'outgoing' ? 'active' : ''}
              onClick={() => setTab('outgoing')}
            >
              Terkirim <span>{outgoing.length}</span>
            </button>
          </div>
          <div className="contact-list">
            {display.map((r) => (
              <div className="contact-row" key={r.id}>
                <button className="person-profile" onClick={() => onProfile(r.user)}>
                  <Avatar
                    name={r.user?.displayName}
                    id={r.user?.avatarId}
                    online={r.user?.online}
                  />
                  <span>
                    <b>{r.user?.displayName}</b>
                    <small>@{r.user?.username}</small>
                  </span>
                </button>
                <div className="row-actions">
                  {tab === 'friends' ? (
                    <>
                      <button className="secondary" onClick={() => onChat(r.user.id)}>
                        <MessageSquare size={16} />
                        Pesan
                      </button>
                      <IconButton
                        label="Hapus pertemanan"
                        onClick={() => {
                          if (confirm('Hapus hubungan pertemanan? Riwayat pesan tetap tersimpan.'))
                            action(`/friends/${r.id}`, { action: 'remove' }, patch);
                        }}
                      >
                        <UserMinus size={16} />
                      </IconButton>
                    </>
                  ) : tab === 'incoming' ? (
                    <>
                      <button
                        className="primary"
                        onClick={() => action(`/friends/${r.id}`, { action: 'accept' }, patch)}
                      >
                        <Check size={16} />
                        Terima
                      </button>
                      <IconButton
                        label="Tolak permintaan"
                        onClick={() => action(`/friends/${r.id}`, { action: 'reject' }, patch)}
                      >
                        <X size={18} />
                      </IconButton>
                    </>
                  ) : (
                    <button
                      className="secondary"
                      onClick={() => action(`/friends/${r.id}`, { action: 'cancel' }, patch)}
                    >
                      Batalkan
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!display.length && (
            <Empty
              icon={Users}
              title={tab === 'friends' ? 'Ruang untuk teman baru' : 'Belum ada permintaan'}
            >
              Cari nama atau username di atas untuk mulai terhubung.
            </Empty>
          )}
        </>
      )}
    </section>
  );
}
