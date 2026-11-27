import { useState, useEffect } from 'react';
import {
  Search,
  Users,
  MessageSquare,
  Archive,
  BellOff,
  Bell,
  Trash2,
  LogOut,
  Shield,
  Flag,
  Ban,
  UserPlus,
  Upload,
  ArrowUpRight,
} from 'lucide-react';
import { api, post, patch, del, upload, chatName, chatAvatar, date } from '../lib/api';
import { Modal, Avatar, Field, ErrorBox, Empty, IconButton, Loading } from './UI';
export function CreateConversation({ onClose, contacts, onCreate, toast }) {
  const [type, setType] = useState('private'),
    [selected, setSelected] = useState([]),
    [people, setPeople] = useState(
      contacts.filter((r) => r.status === 'accepted').map((r) => r.user),
    ),
    [q, setQ] = useState(''),
    [title, setTitle] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  useEffect(() => {
    if (!q.trim()) setPeople(contacts.filter((r) => r.status === 'accepted').map((r) => r.user));
  }, [contacts, q]);
  async function search(e) {
    e.preventDefault();
    try {
      setPeople(await api(`/users/search?q=${encodeURIComponent(q)}`));
    } catch (e) {
      setError(e.message);
    }
  }
  async function create(uid) {
    setBusy(true);
    setError('');
    try {
      const c = await post(
        '/conversations',
        type === 'private' ? { type, userId: uid } : { type, title, userIds: selected },
      );
      onCreate(c);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Mulai percakapan" onClose={onClose}>
      <div className="tabs">
        <button className={type === 'private' ? 'active' : ''} onClick={() => setType('private')}>
          <MessageSquare size={16} />
          Pesan pribadi
        </button>
        <button className={type === 'group' ? 'active' : ''} onClick={() => setType('group')}>
          <Users size={16} />
          Grup baru
        </button>
      </div>
      <ErrorBox error={error} />
      {type === 'group' && (
        <Field label="Nama grup">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            minLength={2}
            maxLength={80}
            placeholder="Misalnya: Tim Kreatif"
          />
        </Field>
      )}
      <form className="search-field" onSubmit={search}>
        <Search size={17} />
        <input
          aria-label="Cari calon peserta"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama atau username…"
          required
        />
        <button className="text-button">Cari</button>
      </form>
      <p className="hint">
        {type === 'group'
          ? `${selected.length} anggota dipilih`
          : 'Pilih teman atau cari pengguna lain.'}
      </p>
      <div className="picker-list">
        {people.map((u) => (
          <button
            key={u.id}
            className="picker-person"
            disabled={busy}
            onClick={() =>
              type === 'private'
                ? create(u.id)
                : setSelected((s) =>
                    s.includes(u.id) ? s.filter((id) => id !== u.id) : [...s, u.id],
                  )
            }
          >
            <Avatar name={u.displayName} id={u.avatarId} />
            <span>
              <b>{u.displayName}</b>
              <small>@{u.username}</small>
            </span>
            {type === 'group' ? (
              <input type="checkbox" readOnly checked={selected.includes(u.id)} tabIndex={-1} />
            ) : (
              <ArrowUpRight size={18} />
            )}
          </button>
        ))}
      </div>
      {!people.length && (
        <Empty icon={Users} title="Cari koneksi pertama Anda">
          Temukan pengguna melalui nama atau username.
        </Empty>
      )}
      {type === 'group' && (
        <button
          className="primary full"
          disabled={title.trim().length < 2 || busy}
          onClick={() => create()}
        >
          Buat grup{selected.length ? ` · ${selected.length + 1} anggota` : ''}
        </button>
      )}
    </Modal>
  );
}
export function ProfileDialog({ person, onClose, onChat, onReport, toast }) {
  const [fresh, setFresh] = useState(person);
  useEffect(() => {
    api(`/users/${person.id}`)
      .then(setFresh)
      .catch(() => {});
  }, [person.id]);
  return (
    <Modal title="Profil pengguna" onClose={onClose}>
      <div className="profile-hero">
        <Avatar name={fresh.displayName} id={fresh.avatarId} size="large" online={fresh.online} />
        <h2>{fresh.displayName}</h2>
        <p>@{fresh.username}</p>
        <p>{fresh.bio || 'Belum ada bio.'}</p>
        {fresh.lastSeen && <small>Terakhir aktif {date(fresh.lastSeen)}</small>}
      </div>
      <button
        className="primary full"
        onClick={() => {
          onChat(fresh.id);
          onClose();
        }}
      >
        <MessageSquare size={17} />
        Mulai percakapan
      </button>
      <div className="dialog-actions">
        <button
          className="secondary danger"
          onClick={async () => {
            if (!confirm(`Blokir ${fresh.displayName}?`)) return;
            try {
              await post(`/users/${fresh.id}/block`);
              toast('Akun diblokir. Kelola blokir di Pengaturan.');
              onClose();
            } catch (e) {
              toast(e.message, true);
            }
          }}
        >
          <Ban size={16} />
          Blokir akun
        </button>
        <button className="secondary" onClick={() => onReport(fresh)}>
          <Flag size={16} />
          Laporkan
        </button>
      </div>
    </Modal>
  );
}
export function ReportDialog({ person, onClose, toast }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [messages, setMessages] = useState([]);
  useEffect(() => {
    let live = true;
    (async () => {
      const cs = await api('/conversations');
      const all = [];
      for (const c of cs.filter((c) => c.members.some((m) => m.userId === person.id))) {
        const result = await api(`/conversations/${c.id}/messages?limit=100`);
        all.push(...result.messages.filter((m) => m.senderId === person.id && !m.deletedAt));
      }
      if (live) setMessages(all);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [person.id]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const v = Object.fromEntries(new FormData(e.currentTarget));
    if (!v.messageId) delete v.messageId;
    try {
      await post('/reports', { ...v, reportedId: person.id });
      toast('Laporan dikirim untuk ditinjau.');
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={`Laporkan ${person.displayName}`} onClose={onClose}>
      <p className="muted">
        Moderator hanya menerima informasi laporan dan pesan bukti yang Anda pilih.
      </p>
      <form onSubmit={submit}>
        <Field label="Kategori">
          <select name="category">
            <option value="spam">Spam</option>
            <option value="harassment">Pelecehan</option>
            <option value="impersonation">Peniruan identitas</option>
            <option value="unsafe-content">Konten berbahaya</option>
            <option value="other">Lainnya</option>
          </select>
        </Field>
        <Field label="Keterangan">
          <textarea
            name="description"
            required
            minLength={5}
            maxLength={2000}
            rows={4}
            placeholder="Jelaskan kejadian yang ingin Anda laporkan…"
          />
        </Field>
        <Field label="Pesan bukti (opsional)">
          <select name="messageId">
            <option value="">Tanpa pesan bukti</option>
            {messages.map((m) => (
              <option key={m.id} value={m.id}>
                {date(m.createdAt)} · {(m.text || 'Lampiran').slice(0, 65)}
              </option>
            ))}
          </select>
        </Field>
        <ErrorBox error={error} />
        <button className="primary full" disabled={busy}>
          Kirim laporan
        </button>
      </form>
    </Modal>
  );
}
export function DetailsDialog({ c, user, contacts, onClose, toast, reload, onProfile }) {
  const member = c.members.find((m) => m.userId === user.id),
    admin = c.type === 'group' && member?.role === 'admin';
  const [error, setError] = useState(''),
    [events, setEvents] = useState([]),
    [inviteId, setInviteId] = useState(''),
    [busy, setBusy] = useState(false);
  const candidates = contacts.filter(
    (r) => r.status === 'accepted' && !c.members.some((m) => m.userId === r.user.id),
  );
  useEffect(() => {
    if (c.type === 'group')
      api(`/conversations/${c.id}/events`)
        .then(setEvents)
        .catch(() => {});
  }, [c]);
  async function act(path, data, close = false) {
    setBusy(true);
    setError('');
    try {
      await patch(`/conversations/${c.id}${path}`, data);
      await reload();
      if (close) onClose();
      else toast('Percakapan diperbarui.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function avatar(e) {
    if (!e.target.files[0]) return;
    try {
      const a = await upload(e.target.files[0], c.id, 'group-avatar');
      await act('/group', { avatarId: a.id });
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <Modal title="Detail percakapan" onClose={onClose}>
      <div className="profile-hero">
        <Avatar
          name={chatName(c, user.id)}
          id={chatAvatar(c, user.id)}
          group={c.type === 'group'}
          size="large"
        />
        <h2>{chatName(c, user.id)}</h2>
        <p>
          {c.type === 'group'
            ? c.description || 'Ruang untuk bertukar ide bersama.'
            : 'Percakapan pribadi'}
        </p>
      </div>
      <ErrorBox error={error} />
      <div className="detail-actions">
        <button
          className="secondary"
          disabled={busy}
          onClick={() => act('/settings', { archived: !c.settings.archived }, true)}
        >
          <Archive size={17} />
          {c.settings.archived ? 'Keluarkan arsip' : 'Arsipkan'}
        </button>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => act('/settings', { muted: !c.settings.muted })}
        >
          {c.settings.muted ? <Bell size={17} /> : <BellOff size={17} />}
          {c.settings.muted ? 'Aktifkan notifikasi' : 'Bisukan'}
        </button>
      </div>
      {admin && (
        <form
          className="group-edit"
          onSubmit={(e) => {
            e.preventDefault();
            act('/group', Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <h3>Informasi grup</h3>
          <label className="secondary file-input">
            <Upload size={16} />
            Ganti foto grup
            <input
              type="file"
              aria-label="Ganti foto grup"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={avatar}
            />
          </label>
          <Field
            label="Nama grup"
            name="title"
            defaultValue={c.title}
            required
            minLength={2}
            maxLength={80}
          />
          <Field label="Deskripsi">
            <textarea name="description" defaultValue={c.description} maxLength={500} rows={2} />
          </Field>
          <button className="primary" disabled={busy}>
            Simpan grup
          </button>
        </form>
      )}
      <div className="section-title">
        <h3>{c.type === 'group' ? 'Anggota' : 'Peserta'}</h3>
        <span>{c.members.length}</span>
      </div>
      {c.members.map((m) => (
        <div className="member-row" key={m.userId}>
          <button
            className="person-profile"
            onClick={() => m.userId !== user.id && onProfile(m.user)}
          >
            <Avatar name={m.user?.displayName} id={m.user?.avatarId} size="tiny" />
            <span>
              <b>{m.userId === user.id ? 'Anda' : m.user?.displayName}</b>
              <small>
                {m.role === 'admin' ? 'Administrator' : 'Anggota'} · {date(m.joinedAt)}
              </small>
            </span>
          </button>
          {admin && (
            <div className="member-controls">
              <button
                className="text-button"
                disabled={busy}
                onClick={() =>
                  act(`/members/${m.userId}`, { action: m.role === 'admin' ? 'demote' : 'promote' })
                }
              >
                {m.role === 'admin' ? 'Turunkan' : 'Jadikan admin'}
              </button>
              {m.userId !== user.id && (
                <IconButton
                  label="Keluarkan anggota"
                  disabled={busy}
                  onClick={() => {
                    if (confirm(`Keluarkan ${m.user?.displayName}?`))
                      act(`/members/${m.userId}`, { action: 'remove' });
                  }}
                >
                  <XIcon />
                </IconButton>
              )}
            </div>
          )}
        </div>
      ))}
      {admin && (
        <form
          className="invite-row"
          onSubmit={async (e) => {
            e.preventDefault();
            setError('');
            try {
              await post(`/conversations/${c.id}/members`, { userId: inviteId });
              setInviteId('');
              await reload();
              toast('Anggota ditambahkan.');
            } catch (e) {
              setError(e.message);
            }
          }}
        >
          <select
            aria-label="Pilih teman untuk diundang"
            value={inviteId}
            onChange={(e) => setInviteId(e.target.value)}
            required
          >
            <option value="">Pilih teman untuk diundang</option>
            {candidates.map((r) => (
              <option key={r.user.id} value={r.user.id}>
                {r.user.displayName}
              </option>
            ))}
          </select>
          <button className="secondary" disabled={!inviteId}>
            <UserPlus size={17} />
            Undang
          </button>
        </form>
      )}
      {events.length > 0 && (
        <details className="group-history">
          <summary>Riwayat keanggotaan & perubahan</summary>
          {events.map((ev, i) => (
            <p key={i}>
              {date(ev.at)} · {ev.action} ·{' '}
              {c.members.find((m) => m.userId === ev.userId)?.user?.displayName ||
                ev.userId ||
                'Grup'}
            </p>
          ))}
        </details>
      )}
      <div className="danger-zone">
        <button
          className="text-button danger"
          onClick={() => {
            if (confirm('Hapus riwayat dari akun Anda? Salinan peserta lain tetap tersedia.'))
              act('/settings', { hidden: true }, true);
          }}
        >
          <Trash2 size={16} />
          Hapus percakapan untuk saya
        </button>
        {c.type === 'group' && (
          <button
            className="text-button danger"
            onClick={() => {
              if (confirm('Keluar dari grup ini?'))
                act(`/members/${user.id}`, { action: 'leave' }, true);
            }}
          >
            <LogOut size={16} />
            Keluar grup
          </button>
        )}
      </div>
    </Modal>
  );
}
function XIcon() {
  return <span aria-hidden="true">×</span>;
}
export function SearchDialog({ conversationId, onClose, onJump, toast }) {
  const [q, setQ] = useState(''),
    [results, setResults] = useState(null),
    [busy, setBusy] = useState(false),
    [scope, setScope] = useState(conversationId || '');
  async function search(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setResults(
        await api(
          `/conversations/search?q=${encodeURIComponent(q)}${scope ? `&conversationId=${scope}` : ''}`,
        ),
      );
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Cari riwayat pesan" onClose={onClose} wide>
      <form onSubmit={search}>
        <div className="search-field">
          <Search size={18} />
          <input
            aria-label="Kata kunci pesan"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            required
            maxLength={100}
            placeholder="Cari kata, ide, atau percakapan…"
          />
          <button className="primary" disabled={busy}>
            Cari
          </button>
        </div>
        {conversationId && (
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={!!scope}
              onChange={(e) => setScope(e.target.checked ? conversationId : '')}
            />
            Hanya percakapan ini
          </label>
        )}
      </form>
      {busy ? (
        <Loading />
      ) : (
        results?.map((m) => (
          <button
            className="search-result"
            key={m.id}
            onClick={() => {
              onJump(m);
              onClose();
            }}
          >
            <Avatar name={m.sender?.displayName} size="tiny" />
            <span>
              <b>
                {m.sender?.displayName}
                <time>{date(m.createdAt)}</time>
              </b>
              <p>{m.text}</p>
              <small>
                Buka di percakapan <ArrowUpRight size={12} />
              </small>
            </span>
          </button>
        ))
      )}
      {results?.length === 0 && (
        <Empty icon={Search} title="Belum ditemukan">
          Coba kata kunci lain.
        </Empty>
      )}
      {results?.length === 50 && (
        <p className="hint">Menampilkan 50 hasil terbaru. Persempit kata kunci untuk hasil lain.</p>
      )}
    </Modal>
  );
}
