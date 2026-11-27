import { useState } from 'react';
import { ArrowRight, ShieldCheck, MessageCircle, Zap, ArrowLeft } from 'lucide-react';
import { post } from '../lib/api';
import { Brand, Field, ErrorBox } from '../components/UI';
export default function Auth({ onLogin }) {
  const reset = new URLSearchParams(location.search).get('reset');
  const [mode, setMode] = useState(reset ? 'reset' : 'login'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (mode === 'forgot') {
        const result = await post('/auth/forgot-password', data);
        setNotice(result.message);
      } else if (mode === 'reset') {
        const result = await post('/auth/reset-password', {
          password: data.password,
          token: reset,
        });
        history.replaceState({}, '', '/');
        setNotice(result.message);
        setMode('login');
      } else {
        const result = await post(`/auth/${mode === 'register' ? 'register' : 'login'}`, data);
        onLogin(result.user);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div className="story-body">
          <span className="eyebrow light">A LITTLE CLOSER, EVERY DAY</span>
          <h1>
            Percakapan kecil.
            <br />
            Koneksi yang
            <br />
            <em>berarti.</em>
          </h1>
          <p>
            Satu ruang untuk bertukar cerita, berbagi ide, dan tetap dekat dengan orang-orang Anda.
          </p>
          <div className="conversation-art" aria-hidden="true">
            <div className="art-bubble">
              <span className="art-avatar">N</span>
              <div>
                <b>Nadia</b>
                <p>Ide berikutnya dimulai dari sini ✨</p>
              </div>
            </div>
            <div className="art-bubble reply">
              Mari kita wujudkan bersama!<span>✓✓</span>
            </div>
            <div className="art-dots">● ● ●</div>
          </div>
          <div className="story-features">
            <span>
              <Zap size={16} /> Real-time
            </span>
            <span>
              <ShieldCheck size={16} /> Akses privat
            </span>
            <span>
              <MessageCircle size={16} /> Personal & grup
            </span>
          </div>
        </div>
        <footer>RUANG UNTUK SETIAP PERCAKAPAN.</footer>
      </section>
      <section className="auth-form-wrap">
        <div className="auth-mobile">
          <Brand />
        </div>
        <div className="auth-form">
          <span className="eyebrow">SELAMAT DATANG DI CHATSPHERE</span>
          <h2>
            {
              {
                login: 'Senang bertemu lagi.',
                register: 'Mulai percakapan Anda.',
                forgot: 'Kembali terhubung.',
                reset: 'Kata sandi baru.',
              }[mode]
            }
          </h2>
          <p className="muted">
            {mode === 'login'
              ? 'Masuk dan lanjutkan cerita yang tertunda.'
              : mode === 'register'
                ? 'Buat akun untuk terhubung dengan dunia Anda.'
                : 'Pulihkan akses akun dengan aman.'}
          </p>
          <form onSubmit={submit}>
            {mode === 'register' && (
              <>
                <Field
                  label="Nama tampilan"
                  name="displayName"
                  placeholder="Nama Anda"
                  required
                  minLength={2}
                  maxLength={60}
                />
                <Field
                  label="Username"
                  name="username"
                  placeholder="nama_anda"
                  pattern="[a-z][a-z0-9_]{2,29}"
                  required
                  autoCapitalize="none"
                />
              </>
            )}
            {mode !== 'reset' && (
              <Field
                label="Alamat email"
                name="email"
                type="email"
                placeholder="nama@email.com"
                required
                autoComplete="email"
              />
            )}
            {mode !== 'forgot' && (
              <>
                <Field
                  label="Kata sandi"
                  name="password"
                  type="password"
                  placeholder="Masukkan kata sandi"
                  minLength={mode === 'login' ? 1 : 10}
                  maxLength={128}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                {mode !== 'login' && (
                  <p className="hint">Minimal 10 karakter, huruf besar, huruf kecil, dan angka.</p>
                )}
              </>
            )}
            {mode === 'login' && (
              <button
                className="text-button forgot"
                type="button"
                onClick={() => {
                  setMode('forgot');
                  setError('');
                }}
              >
                Lupa kata sandi?
              </button>
            )}
            <ErrorBox error={error} />
            {notice && (
              <p className="success" role="status">
                {notice}
              </p>
            )}
            <button className="primary auth-submit" disabled={busy}>
              {busy
                ? 'Memproses…'
                : mode === 'login'
                  ? 'Masuk ke ChatSphere'
                  : mode === 'register'
                    ? 'Buat akun'
                    : mode === 'forgot'
                      ? 'Kirim tautan pemulihan'
                      : 'Simpan kata sandi'}
              <ArrowRight size={18} />
            </button>
          </form>
          <p className="auth-switch">
            {mode === 'login'
              ? 'Belum punya akun?'
              : mode === 'register'
                ? 'Sudah punya akun?'
                : ''}{' '}
            <button
              className="text-button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
                setNotice('');
              }}
            >
              {mode === 'login' ? (
                'Daftar sekarang'
              ) : mode === 'register' ? (
                'Masuk'
              ) : (
                <>
                  <ArrowLeft size={14} /> Kembali masuk
                </>
              )}
            </button>
          </p>
          <div className="auth-note">
            <ShieldCheck size={16} />
            <span>Sesi aman. Anda mengendalikan privasi Anda.</span>
          </div>
        </div>
        <footer className="auth-footer">© {new Date().getFullYear()} ChatSphere</footer>
      </section>
    </main>
  );
}
