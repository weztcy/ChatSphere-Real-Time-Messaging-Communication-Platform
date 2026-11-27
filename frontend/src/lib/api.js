export async function api(path, options = {}) {
  const form = options.body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(!form && options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    body: options.body && !form ? JSON.stringify(options.body) : options.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || 'Permintaan gagal.');
    error.status = res.status;
    if (res.status === 401 && path !== '/auth/me' && path !== '/auth/login')
      window.dispatchEvent(new Event('session-expired'));
    throw error;
  }
  return data;
}
export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });
export const del = (path) => api(path, { method: 'DELETE' });
export async function upload(file, conversationId, kind = 'message') {
  const body = new FormData();
  body.append('file', file);
  body.append('kind', kind);
  if (conversationId) body.append('conversationId', conversationId);
  return api('/files', { method: 'POST', body });
}
export const time = (value) =>
  value ? new Date(value).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
export const date = (value) =>
  value
    ? new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Belum tersedia';
export const chatName = (c, uid) =>
  c.type === 'group'
    ? c.title
    : c.members.find((m) => m.userId !== uid)?.user?.displayName || 'Pengguna';
export const chatAvatar = (c, uid) =>
  c.type === 'group' ? c.avatarId : c.members.find((m) => m.userId !== uid)?.user?.avatarId;
