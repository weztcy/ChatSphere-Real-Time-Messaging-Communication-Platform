import { useEffect, useRef, useId, cloneElement } from 'react';
import { X, MessageCircle, Users, LoaderCircle } from 'lucide-react';
export function Brand({ small = false }) {
  return (
    <div className={`brand ${small ? 'small' : ''}`}>
      <span className="brandmark">
        <MessageCircle size={24} />
      </span>
      {!small && (
        <span>
          ChatSphere<span className="brand-dot">.</span>
        </span>
      )}
    </div>
  );
}
export function Avatar({ name = '?', id, group, online, size = '' }) {
  return (
    <span
      className={`avatar ${size} ${group ? 'group' : ''}`}
      style={{ '--avatar-hue': [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360 }}
    >
      {id ? (
        <img src={`/api/files/${id}`} alt={name} />
      ) : group ? (
        <Users size={21} />
      ) : (
        name
          .split(' ')
          .slice(0, 2)
          .map((s) => s[0])
          .join('')
          .toUpperCase()
      )}
      {online && <i className="online-dot" />}
    </span>
  );
}
export function IconButton({ label, children, ...props }) {
  return (
    <button className="icon-button" aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}
export function Empty({ icon: Icon = MessageCircle, title, children }) {
  return (
    <div className="empty">
      <span>
        <Icon size={32} />
      </span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={24} /> Memuat…
    </div>
  );
}
export function Modal({ title, children, onClose, wide }) {
  const ref = useRef();
  useEffect(() => {
    const prev = document.activeElement;
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const nodes = [
          ...ref.current.querySelectorAll('button,input,select,textarea,a[href]'),
        ].filter((el) => !el.disabled && el.offsetParent !== null);
        const first = nodes[0],
          last = nodes.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', handler);
    ref.current?.querySelector('input,button')?.focus();
    return () => {
      document.removeEventListener('keydown', handler);
      prev?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className={`modal ${wide ? 'wide' : ''}`}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <IconButton label="Tutup" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </header>
        <div className="modal-content">{children}</div>
      </section>
    </div>
  );
}
export function Field({ label, children, ...props }) {
  const controlId = useId();
  return (
    <div className="field">
      <label htmlFor={controlId}>{label}</label>
      {children ? cloneElement(children, { id: controlId }) : <input id={controlId} {...props} />}
    </div>
  );
}
export function ErrorBox({ error }) {
  return error ? (
    <div className="error" role="alert">
      {error}
    </div>
  ) : null;
}
