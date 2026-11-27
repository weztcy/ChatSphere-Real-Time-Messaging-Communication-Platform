import { useState, useEffect } from 'react';
import { ShieldCheck, Flag, CheckCircle, ClipboardList } from 'lucide-react';
import { api, patch, post, date } from '../lib/api';
import { Empty, ErrorBox, Field, Loading } from '../components/UI';
export default function Moderation({ toast }) {
  const [reports, setReports] = useState([]),
    [status, setStatus] = useState(''),
    [selected, setSelected] = useState(null),
    [audit, setAudit] = useState([]),
    [tab, setTab] = useState('reports'),
    [loading, setLoading] = useState(true),
    [hasMore, setHasMore] = useState(false),
    [loadingMore, setLoadingMore] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function load() {
    setLoading(true);
    try {
      const [rs, logs] = await Promise.all([
        api(`/admin/reports${status ? `?status=${status}` : ''}`),
        api('/admin/audit'),
      ]);
      setReports(rs);
      setHasMore(rs.length === 50);
      setAudit(logs);
      setSelected((s) => s && rs.find((r) => r.id === s.id));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [status]);
  async function action(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const v = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await post(`/admin/reports/${selected.id}/actions`, v);
      await load();
      toast('Tindakan moderasi dicatat.');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="page-panel">
      <header className="page-heading">
        <div>
          <span className="eyebrow">TRUST & SAFETY</span>
          <h1>
            Ruang yang lebih aman<span>.</span>
          </h1>
          <p>Tinjau laporan dan catat setiap tindakan dengan transparan.</p>
        </div>
        <span className="stat-pill">
          <ShieldCheck size={16} />
          Administrator
        </span>
      </header>
      <div className="tabs">
        <button className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>
          <Flag size={16} />
          Laporan
        </button>
        <button className={tab === 'audit' ? 'active' : ''} onClick={() => setTab('audit')}>
          <ClipboardList size={16} />
          Audit moderasi
        </button>
      </div>
      <ErrorBox error={error} />
      {tab === 'audit' ? (
        <div className="audit-list">
          {audit.map((a) => (
            <article key={a.id}>
              <b>{a.action}</b>
              <span>{date(a.createdAt)}</span>
              <p>{a.metadata?.reason || a.metadata?.status}</p>
              <small>
                Pelaksana: {a.actorId} · Akun: {a.targetId}
              </small>
            </article>
          ))}
          {!audit.length && <Empty title="Belum ada tindakan moderasi" />}
        </div>
      ) : (
        <>
          <div className="filter-row">
            <label>
              Status laporan{' '}
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Semua status</option>
                <option value="new">Baru</option>
                <option value="reviewing">Ditinjau</option>
                <option value="actioned">Ditindaklanjuti</option>
                <option value="closed">Ditutup</option>
              </select>
            </label>
            <button className="text-button" onClick={load}>
              Segarkan
            </button>
          </div>
          <div className="moderation-layout">
            <div className="reports-list">
              {loading ? (
                <Loading />
              ) : (
                reports.map((r) => (
                  <button
                    className={`report-item ${selected?.id === r.id ? 'active' : ''}`}
                    key={r.id}
                    onClick={() => setSelected(r)}
                  >
                    <span className={`report-status ${r.status}`}>{r.status}</span>
                    <h3>{r.reported?.displayName || r.reportedId}</h3>
                    <p>
                      {r.category} · {date(r.createdAt)}
                    </p>
                    <small>{r.description}</small>
                  </button>
                ))
              )}
              {!loading && !reports.length && (
                <Empty icon={CheckCircle} title="Tidak ada laporan">
                  Laporan pengguna akan muncul di sini.
                </Empty>
              )}
              {hasMore && (
                <button
                  className="secondary"
                  disabled={loadingMore}
                  onClick={async () => {
                    setLoadingMore(true);
                    try {
                      const more = await api(
                        `/admin/reports?before=${reports.at(-1).id}${status ? `&status=${status}` : ''}`,
                      );
                      setReports((rs) => [...rs, ...more]);
                      setHasMore(more.length === 50);
                    } catch (e) {
                      toast(e.message, true);
                    } finally {
                      setLoadingMore(false);
                    }
                  }}
                >
                  Muat laporan sebelumnya
                </button>
              )}
            </div>
            <div className="report-detail">
              {selected ? (
                <>
                  <span className="eyebrow">DETAIL LAPORAN</span>
                  <h2>{selected.reported?.displayName}</h2>
                  <p className="muted">
                    @{selected.reported?.username} · Akun: {selected.reported?.status}
                  </p>
                  <p className="report-description">{selected.description}</p>
                  <div className="report-evidence">
                    <b>Bukti yang dilaporkan</b>
                    <p>{selected.evidence?.text || 'Tidak ada teks pesan yang disertakan.'}</p>
                    {selected.evidence?.attachmentNames?.map((n, i) => (
                      <small key={i}>Lampiran: {n}</small>
                    ))}
                    {selected.evidence?.createdAt && (
                      <small>{date(selected.evidence.createdAt)}</small>
                    )}
                  </div>
                  <p className="hint">
                    Panel ini tidak menyediakan akses ke riwayat percakapan pribadi.
                  </p>
                  <Field label="Status penanganan">
                    <select
                      value={selected.status}
                      onChange={async (e) => {
                        try {
                          await patch(`/admin/reports/${selected.id}`, { status: e.target.value });
                          await load();
                          toast('Status diperbarui.');
                        } catch (e) {
                          setError(e.message);
                        }
                      }}
                    >
                      <option value="new">Baru</option>
                      <option value="reviewing">Ditinjau</option>
                      <option value="actioned">Ditindaklanjuti</option>
                      <option value="closed">Ditutup</option>
                    </select>
                  </Field>
                  <form onSubmit={action}>
                    <h3>Tindakan akun</h3>
                    <Field label="Jenis tindakan">
                      <select name="action">
                        <option value="warn">Berikan peringatan</option>
                        <option value="restrict">Batasi pengiriman</option>
                        <option value="suspend">Tangguhkan akun</option>
                        <option value="disable">Nonaktifkan akun</option>
                        <option value="restore">Pulihkan akun</option>
                      </select>
                    </Field>
                    <Field label="Alasan (tercatat di audit & dikirim ke pengguna)">
                      <textarea name="reason" required minLength={5} maxLength={1000} rows={3} />
                    </Field>
                    <button className="primary" disabled={busy}>
                      Terapkan tindakan
                    </button>
                  </form>
                </>
              ) : (
                <Empty icon={Flag} title="Pilih laporan">
                  Buka laporan untuk meninjau bukti yang disertakan.
                </Empty>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
