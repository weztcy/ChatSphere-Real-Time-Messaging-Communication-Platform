import { useState, useEffect } from 'react';
import { UserRound, Shield, Monitor, Bell, LogOut, Upload, Check, Lock } from 'lucide-react';
import { api, patch, post, del, upload, date } from '../lib/api';
import { Avatar, Field, ErrorBox, Empty } from '../components/UI';
export default function Settings({ user, sessionId, onUser, onLogout, toast }) {
  const [tab, setTab] = useState('profile'),
    [sessions, setSessions] = useState([]),
    [blocks, setBlocks] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function load() {
    try {
      const [s, b] = await Promise.all([api('/auth/sessions'), api('/users/blocks')]);
      setSessions(s);
      setBlocks(b);
    } catch (e) {
      toast(e.message, true);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function save(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    const payload =
      tab === 'profile'
        ? data
        : {
            privacy: Object.fromEntries(
              Object.entries(data).map(([k, v]) => [
                k,
                ['discoverable', 'notifications', 'previews'].includes(k) ? v === 'true' : v,
              ]),
            ),
          };
    try {
      onUser(await patch('/users/me', payload));
      toast('Pengaturan berhasil disimpan.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function avatar(e) {
    if (!e.target.files[0]) return;
    setBusy(true);
    try {
      const a = await upload(e.target.files[0], null, 'avatar');
      onUser(await patch('/users/me', { avatarId: a.id }));
      toast('Foto profil diperbarui.');
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  const visibility = (name, label) => (
    <Field label={label}>
      <select name={name} defaultValue={user.privacy[name]}>
        <option value="everyone">Semua orang</option>
        <option value="friends">Hanya teman</option>
        <option value="nobody">Tidak seorang pun</option>
      </select>
    </Field>
  );
  const boolean = (name, label) => (
    <Field label={label}>
      <select name={name} defaultValue={String(user.privacy[name])}>
        <option value="true">Aktif</option>
        <option value="false">Nonaktif</option>
      </select>
    </Field>
  );
  return (
    <section className="page-panel">
      <header className="page-heading">
        <div>
          <span className="eyebrow">MAKE IT YOURS</span>
          <h1>
            Pengaturan akun<span>.</span>
          </h1>
          <p>Profil, preferensi, dan privasi dalam kendali Anda.</p>
        </div>
        <button
          className="secondary"
          onClick={async () => {
            try {
              await post('/auth/logout');
              onLogout();
            } catch (e) {
              toast(e.message, true);
            }
          }}
        >
          <LogOut size={16} />
          Keluar dari akun
        </button>
      </header>
      <div className="settings-layout">
        <nav className="settings-nav">
          {[
            ['profile', 'Profil saya', UserRound],
            ['privacy', 'Privasi & blokir', Shield],
            ['notifications', 'Notifikasi', Bell],
            ['sessions', 'Perangkat & sesi', Monitor],
          ].map(([v, label, Icon]) => (
            <button
              className={tab === v ? 'active' : ''}
              key={v}
              onClick={() => {
                setTab(v);
                setError('');
              }}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <div className="settings-content">
          <ErrorBox error={error} />
          {tab === 'profile' && (
            <>
              <h2>Profil saya</h2>
              <p className="muted">Beri sentuhan pribadi pada setiap percakapan.</p>
              <div className="avatar-edit">
                <Avatar name={user.displayName} id={user.avatarId} size="large" />
                <label className="secondary file-input">
                  <Upload size={16} />
                  Ganti foto
                  <input
                    aria-label="Ganti foto profil"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={avatar}
                    disabled={busy}
                  />
                </label>
                {user.avatarId && (
                  <button
                    className="text-button"
                    onClick={async () => {
                      try {
                        onUser(await patch('/users/me', { avatarId: null }));
                      } catch (e) {
                        toast(e.message, true);
                      }
                    }}
                  >
                    Hapus foto
                  </button>
                )}
              </div>
              <form onSubmit={save}>
                <Field
                  label="Nama tampilan"
                  name="displayName"
                  defaultValue={user.displayName}
                  minLength={2}
                  maxLength={60}
                  required
                />
                <Field label="Bio">
                  <textarea
                    name="bio"
                    defaultValue={user.bio}
                    maxLength={300}
                    rows={3}
                    placeholder="Ceritakan sedikit tentang Anda…"
                  />
                </Field>
                <div className="read-only">
                  <span>Username</span>
                  <b>@{user.username}</b>
                  <span>Email</span>
                  <b>{user.email}</b>
                </div>
                <button className="primary" disabled={busy}>
                  <Check size={17} />
                  Simpan perubahan
                </button>
              </form>
            </>
          )}
          {tab === 'privacy' && (
            <>
              <h2>Privasi & keamanan</h2>
              <p className="muted">Tentukan bagaimana orang lain dapat terhubung.</p>
              <form key="privacy" onSubmit={save}>
                {visibility('presence', 'Siapa yang dapat melihat status online')}
                {visibility('lastSeen', 'Siapa yang dapat melihat last seen')}
                {visibility('contact', 'Siapa yang dapat menghubungi & mengundang Anda')}
                {boolean('discoverable', 'Muncul dalam pencarian pengguna')}
                <button className="primary" disabled={busy}>
                  Simpan privasi
                </button>
              </form>
              <div className="section-title">
                <h3>Daftar blokir</h3>
                <span>{blocks.length} akun</span>
              </div>
              {blocks.map((b) => (
                <div className="contact-row" key={b.id}>
                  <div className="person-profile">
                    <Avatar name={b.user?.displayName} />
                    <b>{b.user?.displayName}</b>
                  </div>
                  <button
                    className="secondary"
                    onClick={async () => {
                      try {
                        await del(`/users/${b.user.id}/block`);
                        await load();
                        toast('Blokir dibuka.');
                      } catch (e) {
                        toast(e.message, true);
                      }
                    }}
                  >
                    Buka blokir
                  </button>
                </div>
              ))}
              {!blocks.length && <p className="muted">Tidak ada akun yang diblokir.</p>}
            </>
          )}
          {tab === 'notifications' && (
            <>
              <h2>Preferensi notifikasi</h2>
              <p className="muted">Atur notifikasi dalam aplikasi Anda.</p>
              <form key="notifications" onSubmit={save}>
                {boolean('notifications', 'Notifikasi pesan baru')}
                {boolean('previews', 'Tampilkan cuplikan pesan dalam notifikasi')}
                <button className="primary" disabled={busy}>
                  Simpan preferensi
                </button>
              </form>
              <p className="hint">
                Pengaturan ini berlaku untuk notifikasi baru. Percakapan yang dibisukan tidak
                membuat notifikasi pesan.
              </p>
            </>
          )}
          {tab === 'sessions' && (
            <>
              <div className="section-title">
                <h2>Perangkat & sesi</h2>
                <button
                  className="secondary"
                  onClick={async () => {
                    try {
                      await post('/auth/sessions/revoke-others');
                      await load();
                      toast('Sesi lain diakhiri.');
                    } catch (e) {
                      toast(e.message, true);
                    }
                  }}
                >
                  Akhiri sesi lain
                </button>
              </div>
              <p className="muted">Sesi dicabut langsung kehilangan akses, termasuk WebSocket.</p>
              {sessions.map((s) => (
                <div className="session-card" key={s.id}>
                  <Monitor size={22} />
                  <div>
                    <b>{s.device}</b>
                    <small>Aktivitas: {date(s.lastActivity)}</small>
                    <small>Berakhir: {date(s.expiresAt)}</small>
                    <span className={`session-state ${s.current ? 'current' : ''}`}>
                      {s.revokedAt
                        ? 'Dicabut'
                        : new Date(s.expiresAt) < new Date()
                          ? 'Kedaluwarsa'
                          : s.current
                            ? 'Perangkat ini'
                            : 'Aktif'}
                    </span>
                  </div>
                  {!s.revokedAt && (
                    <button
                      className="text-button danger"
                      onClick={async () => {
                        if (s.current && !confirm('Akhiri sesi ini dan keluar?')) return;
                        try {
                          await del(`/auth/sessions/${s.id}`);
                          if (s.current) onLogout();
                          else await load();
                        } catch (e) {
                          toast(e.message, true);
                        }
                      }}
                    >
                      Akhiri
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
