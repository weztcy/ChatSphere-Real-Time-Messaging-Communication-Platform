import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Send,
  Paperclip,
  Smile,
  Search,
  Info,
  ArrowLeft,
  Check,
  CheckCheck,
  Clock3,
  AlertCircle,
  Trash2,
  FileText,
  X,
  ArrowDown,
} from 'lucide-react';
import { api, post, del, upload, time, date, chatName, chatAvatar } from '../lib/api';
import { Avatar, IconButton, Empty, Loading, ErrorBox } from './UI';
const merge = (a, b) =>
  [...new Map([...a, ...b].map((m) => [m.id, m])).values()].sort((x, y) => x.seq - y.seq);
function Receipt({ message }) {
  if (message.localStatus === 'failed')
    return (
      <span className="failed">
        <AlertCircle size={13} /> Gagal
      </span>
    );
  if (message.localStatus === 'sending') return <Clock3 size={13} />;
  const rs = message.receipts || [],
    read = rs.filter((r) => r.readAt).length,
    delivered = rs.some((r) => r.deliveredAt);
  return (
    <span className={read ? 'read' : ''} title={`${read}/${rs.length} dibaca`}>
      {read || delivered ? <CheckCheck size={15} /> : <Check size={15} />}{' '}
      {read > 0 && rs.length > 1 ? read : ''}
    </span>
  );
}
export default function ChatPanel({
  conversation: c,
  user,
  socket,
  sync,
  toast,
  onDetails,
  onBack,
  onSearch,
  jump,
  onJumpDone,
  policy,
}) {
  const [messages, setMessages] = useState([]),
    [hasMore, setHasMore] = useState(false),
    [loading, setLoading] = useState(true),
    [text, setText] = useState(''),
    [files, setFiles] = useState([]),
    [uploading, setUploading] = useState(false),
    [typing, setTyping] = useState({}),
    [error, setError] = useState(''),
    [emoji, setEmoji] = useState(false);
  const list = useRef(),
    end = useRef(),
    latest = useRef([]),
    seen = useRef(new Set()),
    typingAt = useRef(0),
    bottom = useRef(true),
    loadingOlder = useRef(false),
    initial = useRef(true);
  latest.current = messages;
  useEffect(() => {
    let live = true;
    seen.current.clear();
    initial.current = true;
    setMessages([]);
    setFiles([]);
    setText('');
    setLoading(true);
    setError('');
    api(`/conversations/${c.id}/messages`)
      .then((data) => {
        if (live) {
          setMessages(data.messages);
          setHasMore(data.hasMore);
        }
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [c.id]);
  useEffect(() => {
    if (!socket) return;
    const message = (m) => {
      if (m.conversationId === c.id) {
        setMessages((ms) =>
          merge(
            ms.filter((x) => x.clientMessageId !== m.clientMessageId),
            [m],
          ),
        );
        setTyping((t) => ({ ...t, [m.senderId]: null }));
      }
    };
    const receipt = (m) => {
      if (m.conversationId === c.id)
        setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, receipts: m.receipts } : x)));
    };
    const deleted = (m) => {
      if (m.conversationId === c.id)
        setMessages((ms) =>
          ms.map((x) =>
            x.id === m.id
              ? { ...x, deletedAt: new Date().toISOString(), text: '', attachments: [] }
              : x,
          ),
        );
    };
    const hidden = (m) => {
      if (m.conversationId === c.id) setMessages((ms) => ms.filter((x) => x.id !== m.id));
    };
    const typed = (t) => {
      if (t.conversationId === c.id)
        setTyping((ts) => ({ ...ts, [t.userId]: t.active ? t : null }));
    };
    socket.on('message:new', message);
    socket.on('message:receipt', receipt);
    socket.on('message:deleted', deleted);
    socket.on('message:hidden', hidden);
    socket.on('typing', typed);
    return () => {
      socket.off('message:new', message);
      socket.off('message:receipt', receipt);
      socket.off('message:deleted', deleted);
      socket.off('message:hidden', hidden);
      socket.off('typing', typed);
    };
  }, [socket, c.id]);
  useEffect(() => {
    if (!sync || loading) return;
    let live = true;
    (async () => {
      let after = Math.max(0, ...latest.current.filter((m) => !m.localStatus).map((m) => m.seq));
      let more = true;
      while (live && more) {
        const data = await api(`/conversations/${c.id}/messages?after=${after}&limit=100`);
        if (!live) return;
        setMessages((ms) => merge(ms, data.messages));
        more = data.hasMore;
        if (!data.messages.length) break;
        after = data.messages.at(-1).seq;
      }
    })().catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [sync, c.id, loading]);
  useEffect(() => {
    if (jump?.conversationId !== c.id || loading) return;
    let live = true;
    api(`/conversations/${c.id}/messages?around=${jump.id}`)
      .then((data) => {
        if (live) {
          setMessages((ms) => merge(ms, data.messages));
          setTimeout(() => {
            const el = document.getElementById(`message-${jump.id}`);
            el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            el?.classList.add('highlight');
            setTimeout(() => el?.classList.remove('highlight'), 2500);
          }, 100);
          onJumpDone();
        }
      })
      .catch((e) => toast(e.message, true));
    return () => {
      live = false;
    };
  }, [jump, c.id, loading, onJumpDone, toast]);
  useEffect(() => {
    if (!loading && (initial.current || bottom.current)) {
      end.current?.scrollIntoView({ behavior: initial.current ? 'instant' : 'smooth' });
      initial.current = false;
    }
  }, [messages.length, loading]);
  const markVisible = useCallback(() => {
    if (document.visibilityState !== 'visible' || !document.hasFocus() || !list.current) return;
    const rect = list.current.getBoundingClientRect();
    const ids = latest.current
      .filter(
        (m) =>
          m.senderId !== user.id &&
          !seen.current.has(m.id) &&
          !m.localStatus &&
          document.getElementById(`message-${m.id}`),
      )
      .filter((m) => {
        const r = document.getElementById(`message-${m.id}`).getBoundingClientRect();
        return r.top < rect.bottom && r.bottom > rect.top;
      })
      .map((m) => m.id);
    if (!ids.length) return;
    ids.forEach((id) => seen.current.add(id));
    for (let i = 0; i < ids.length; i += 100) {
      const batch = ids.slice(i, i + 100);
      post(`/conversations/${c.id}/receipts`, { messageIds: batch, read: true }).catch(() =>
        batch.forEach((id) => seen.current.delete(id)),
      );
    }
  }, [c.id, user.id]);
  useEffect(() => {
    const ids = messages
      .filter(
        (m) =>
          m.senderId !== user.id &&
          !m.localStatus &&
          !m.receipts?.find((r) => r.userId === user.id)?.deliveredAt,
      )
      .map((m) => m.id);
    for (let i = 0; i < ids.length; i += 100)
      post(`/conversations/${c.id}/receipts`, { messageIds: ids.slice(i, i + 100) }).catch(
        () => {},
      );
    const timer = setTimeout(markVisible, 250);
    window.addEventListener('focus', markVisible);
    document.addEventListener('visibilitychange', markVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', markVisible);
      document.removeEventListener('visibilitychange', markVisible);
    };
  }, [messages, user.id, c.id, markVisible]);
  useEffect(() => {
    const t = setInterval(
      () =>
        setTyping((ts) =>
          Object.fromEntries(Object.entries(ts).filter(([, v]) => v && v.expiresAt > Date.now())),
        ),
      1000,
    );
    return () => clearInterval(t);
  }, []);
  async function older() {
    if (loadingOlder.current || !hasMore) return;
    loadingOlder.current = true;
    try {
      const before = messages.find((m) => !m.localStatus)?.seq;
      const data = await api(`/conversations/${c.id}/messages?before=${before}`);
      const height = list.current.scrollHeight;
      setMessages((ms) => merge(data.messages, ms));
      setHasMore(data.hasMore);
      requestAnimationFrame(() => {
        list.current.scrollTop += list.current.scrollHeight - height;
      });
    } catch (e) {
      toast(e.message, true);
    } finally {
      loadingOlder.current = false;
    }
  }
  async function send(payload) {
    const draft = payload || {
      clientMessageId: crypto.randomUUID(),
      text: text.trim(),
      attachmentIds: files.map((f) => f.id),
    };
    if (!draft.text && !draft.attachmentIds.length) return;
    const pending = {
      id: draft.clientMessageId,
      ...draft,
      conversationId: c.id,
      senderId: user.id,
      sender: user,
      attachments: files,
      createdAt: new Date().toISOString(),
      seq: Number.MAX_SAFE_INTEGER,
      localStatus: 'sending',
    };
    setMessages((ms) => [
      ...ms.filter((m) => m.clientMessageId !== draft.clientMessageId),
      pending,
    ]);
    bottom.current = true;
    if (!payload) {
      setText('');
      setFiles([]);
      setEmoji(false);
    }
    socket?.emit('typing', { conversationId: c.id, active: false });
    try {
      const saved = await post(`/conversations/${c.id}/messages`, draft);
      setMessages((ms) =>
        merge(
          ms.filter((m) => m.clientMessageId !== draft.clientMessageId),
          [saved],
        ),
      );
    } catch (e) {
      setMessages((ms) =>
        ms.map((m) =>
          m.clientMessageId === draft.clientMessageId
            ? { ...m, localStatus: 'failed', retry: draft }
            : m,
        ),
      );
      toast(e.message, true);
    }
  }
  async function attach(e) {
    const selected = [...e.target.files];
    e.target.value = '';
    if (selected.length + files.length > 5) return toast('Maksimal 5 lampiran per pesan.', true);
    setUploading(true);
    try {
      const results = [];
      for (const f of selected) {
        if (f.size > policy.maxFileMB * 1024 * 1024)
          throw new Error(`File maksimal ${policy.maxFileMB} MB.`);
        results.push(await upload(f, c.id));
      }
      setFiles((fs) => [...fs, ...results]);
    } catch (e) {
      toast(e.message, true);
    } finally {
      setUploading(false);
    }
  }
  async function remove(m, everyone) {
    if (everyone && !confirm('Hapus pesan ini untuk semua peserta?')) return;
    try {
      await del(`/conversations/${c.id}/messages/${m.id}?everyone=${everyone}`);
    } catch (e) {
      toast(e.message, true);
    }
  }
  const other = c.members.find((m) => m.userId !== user.id)?.user;
  return (
    <section className="chat-panel">
      <header className="chat-header">
        <IconButton
          label="Kembali ke daftar percakapan"
          className="icon-button mobile-back"
          onClick={onBack}
        >
          <ArrowLeft size={20} />
        </IconButton>
        <button className="chat-identity" onClick={onDetails}>
          <Avatar
            name={chatName(c, user.id)}
            id={chatAvatar(c, user.id)}
            group={c.type === 'group'}
            online={other?.online}
          />
          <span>
            <b>{chatName(c, user.id)}</b>
            <small>
              {c.type === 'group'
                ? `${c.members.length} anggota · Percakapan grup`
                : other?.online
                  ? 'Online sekarang'
                  : other?.lastSeen
                    ? `Terakhir aktif ${date(other.lastSeen)}`
                    : 'Percakapan pribadi'}
            </small>
          </span>
        </button>
        <div className="header-actions">
          <IconButton label="Cari pesan" onClick={onSearch}>
            <Search size={20} />
          </IconButton>
          <IconButton label="Detail percakapan" onClick={onDetails}>
            <Info size={20} />
          </IconButton>
        </div>
      </header>
      <div className="chat-context">
        <ShieldNote /> <span>Hanya peserta yang berhak dapat mengakses percakapan ini.</span>
      </div>
      <ErrorBox error={error} />
      <div
        className="message-list"
        ref={list}
        onScroll={() => {
          bottom.current =
            list.current.scrollHeight - list.current.scrollTop - list.current.clientHeight < 100;
          markVisible();
          if (list.current.scrollTop < 70 && hasMore && !loading && !initial.current) older();
        }}
        onLoadCapture={markVisible}
      >
        {loading ? (
          <Loading />
        ) : (
          <>
            {hasMore && (
              <button className="load-older" onClick={older}>
                Muat pesan sebelumnya
              </button>
            )}
            {!messages.length && (
              <Empty title="Cerita dimulai di sini">
                Kirim pesan pertama Anda. Sapaan kecil bisa berarti banyak.
              </Empty>
            )}
            {messages.map((m, index) => {
              const own = m.senderId === user.id,
                day = new Date(m.createdAt).toLocaleDateString('id-ID', { dateStyle: 'long' }),
                prevDay =
                  index &&
                  new Date(messages[index - 1].createdAt).toLocaleDateString('id-ID', {
                    dateStyle: 'long',
                  });
              return (
                <div key={m.id}>
                  {day !== prevDay && (
                    <div className="date-divider">
                      <span>{day}</span>
                    </div>
                  )}
                  <article id={`message-${m.id}`} className={`message ${own ? 'own' : ''}`}>
                    <div className="message-avatar">
                      {!own && (
                        <Avatar name={m.sender?.displayName} id={m.sender?.avatarId} size="tiny" />
                      )}
                    </div>
                    <div className="message-body">
                      {!own && c.type === 'group' && (
                        <b className="sender-name">{m.sender?.displayName}</b>
                      )}
                      <div className={`bubble ${m.deletedAt ? 'deleted' : ''}`}>
                        {m.deletedAt ? (
                          'Pesan telah dihapus'
                        ) : (
                          <>
                            {m.text && <p>{m.text}</p>}
                            {m.attachments?.map((a) => (
                              <a
                                key={a.id}
                                className="attachment"
                                href={`/api/files/${a.id}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {a.mime?.startsWith('image/') ? (
                                  <img
                                    src={`/api/files/${a.id}`}
                                    alt={a.originalName}
                                    loading="lazy"
                                  />
                                ) : (
                                  <FileText size={24} />
                                )}
                                <span>
                                  {a.originalName}
                                  <small>{(a.size / 1024).toFixed(1)} KB · Buka lampiran</small>
                                </span>
                              </a>
                            ))}
                          </>
                        )}
                        <div className="message-meta">
                          <time dateTime={m.createdAt}>{time(m.createdAt)}</time>
                          {own && <Receipt message={m} />}
                        </div>
                      </div>
                      <div className="message-tools">
                        {m.localStatus === 'failed' ? (
                          <button className="text-button" onClick={() => send(m.retry)}>
                            Coba kirim lagi
                          </button>
                        ) : (
                          !m.localStatus && (
                            <>
                              <IconButton label="Hapus untuk saya" onClick={() => remove(m, false)}>
                                <Trash2 size={12} />
                              </IconButton>
                              {own &&
                                !m.deletedAt &&
                                Date.now() - new Date(m.createdAt) <
                                  policy.deleteMinutes * 60000 && (
                                  <button className="text-button" onClick={() => remove(m, true)}>
                                    Hapus untuk semua
                                  </button>
                                )}
                            </>
                          )
                        )}
                      </div>
                    </div>
                  </article>
                </div>
              );
            })}
            <div ref={end} />
          </>
        )}
      </div>
      <div className="typing-line">
        {Object.values(typing)
          .filter(Boolean)
          .map((t) => t.displayName)
          .join(', ')}
        {Object.values(typing).some(Boolean) && ' sedang mengetik…'}
      </div>
      <div className="composer-wrap">
        {files.length > 0 && (
          <div className="file-chips">
            {files.map((f) => (
              <span key={f.id}>
                <FileText size={14} />
                {f.originalName}
                <IconButton
                  label={`Hapus lampiran ${f.originalName}`}
                  onClick={() => setFiles((fs) => fs.filter((x) => x.id !== f.id))}
                >
                  <X size={14} />
                </IconButton>
              </span>
            ))}
          </div>
        )}
        {emoji && (
          <div className="emoji-picker">
            {['😊', '❤️', '👍', '🎉', '✨', '🙏', '😂', '👋', '🚀', '💡', '🔥', '✅'].map((em) => (
              <button key={em} onClick={() => setText((t) => t + em)}>
                {em}
              </button>
            ))}
          </div>
        )}
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label className="icon-button file-input" title="Tambah lampiran">
            <Paperclip size={21} />
            <input
              type="file"
              aria-label="Tambah lampiran"
              onChange={attach}
              multiple
              disabled={uploading}
              accept="image/png,image/jpeg,image/gif,image/webp,.pdf,.docx,.xlsx,.pptx,.zip,.txt,.csv"
            />
          </label>
          <textarea
            aria-label="Tulis pesan"
            placeholder={uploading ? 'Mengunggah lampiran…' : 'Tulis pesan Anda…'}
            value={text}
            maxLength={5000}
            rows={1}
            onChange={(e) => {
              setText(e.target.value);
              if (Date.now() - typingAt.current > 1500) {
                socket?.emit('typing', { conversationId: c.id, active: true });
                typingAt.current = Date.now();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <IconButton label="Pilih emoji" type="button" onClick={() => setEmoji((v) => !v)}>
            <Smile size={21} />
          </IconButton>
          <button
            className="send-button"
            aria-label="Kirim pesan"
            disabled={uploading || (!text.trim() && !files.length)}
          >
            <Send size={19} />
          </button>
        </form>
        <p className="composer-hint">Enter untuk mengirim · Shift + Enter untuk baris baru</p>
      </div>
    </section>
  );
}
function ShieldNote() {
  return <span className="shield-dot">●</span>;
}
