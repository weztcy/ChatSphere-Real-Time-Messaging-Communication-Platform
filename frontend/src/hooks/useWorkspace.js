import { useState, useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { api, post } from '../lib/api';
export function useWorkspace(user, onExpired, toast) {
  const [conversations, setConversations] = useState([]),
    [contacts, setContacts] = useState([]),
    [notifications, setNotifications] = useState([]),
    [connected, setConnected] = useState(false),
    [sync, setSync] = useState(0),
    [socket, setSocket] = useState(null),
    [loading, setLoading] = useState(true);
  const timer = useRef();
  const reloadConversations = useCallback(async () => {
    try {
      setConversations(await api('/conversations'));
    } catch (e) {
      toast(e.message, true);
    } finally {
      setLoading(false);
    }
  }, [toast]);
  const reloadContacts = useCallback(async () => {
    try {
      setContacts(await api('/friends'));
    } catch (e) {
      toast(e.message, true);
    }
  }, [toast]);
  const reloadNotifications = useCallback(async () => {
    try {
      setNotifications(await api('/notifications'));
    } catch (e) {
      toast(e.message, true);
    }
  }, [toast]);
  const loadMoreNotifications = useCallback(async () => {
    if (!notifications.length) return;
    const more = await api(`/notifications?before=${notifications.at(-1).id}`);
    setNotifications((ns) => [...new Map([...ns, ...more].map((n) => [n.id, n])).values()]);
    if (!more.length) toast('Semua notifikasi telah dimuat.');
  }, [notifications, toast]);
  useEffect(() => {
    reloadConversations();
    reloadContacts();
    reloadNotifications();
    const s = io({ transports: ['websocket'], withCredentials: true });
    setSocket(s);
    const changed = () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(reloadConversations, 120);
    };
    s.on('connect', () => {
      setConnected(true);
      setSync((n) => n + 1);
      reloadConversations();
      reloadContacts();
      reloadNotifications();
    });
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', () => {
      setConnected(false);
      api('/auth/me').catch((e) => {
        if ([401, 403].includes(e.status)) onExpired();
      });
    });
    s.on('conversations:changed', changed);
    s.on('presence', changed);
    s.on('contacts:changed', reloadContacts);
    s.on('notifications:changed', reloadNotifications);
    s.on('message:new', (m) => {
      if (m.senderId !== user.id)
        post(`/conversations/${m.conversationId}/receipts`, { messageIds: [m.id] }).catch(() => {});
      changed();
    });
    s.on('message:deleted', changed);
    s.on('message:hidden', changed);
    s.on('message:receipt', changed);
    s.on('notification', (n) => {
      setNotifications((ns) => [n, ...ns.filter((x) => x.id !== n.id)].slice(0, 50));
      if (document.visibilityState === 'visible') toast(`${n.title}: ${n.body}`);
    });
    return () => {
      clearTimeout(timer.current);
      s.disconnect();
    };
  }, [user.id, reloadConversations, reloadContacts, reloadNotifications, onExpired, toast]);
  return {
    conversations,
    contacts,
    notifications,
    connected,
    sync,
    socket,
    loading,
    reloadConversations,
    reloadContacts,
    reloadNotifications,
    loadMoreNotifications,
  };
}
