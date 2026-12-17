export interface RecentConversationItem {
  id: string;
  title: string;
  documentIds: string[];
  updatedAt: string;
}

const STORAGE_KEY = 'docqa.recent_conversations.v2';
const storageKey = (userId: string): string => `${STORAGE_KEY}:${userId}`;
const LEGACY_KEY = 'docqa.recent_conversations.v1';
const MAX_ITEMS = 20;

export const recentConversationsStore = {
  discardLegacy(): void {
    try {
      localStorage.removeItem(LEGACY_KEY);
    } catch {
      // ignore
    }
  },
  list(userId: string): RecentConversationItem[] {
    try {
      const raw = localStorage.getItem(storageKey(userId));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as RecentConversationItem[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  addOrUpdate(userId: string, item: RecentConversationItem): void {
    try {
      const current = this.list(userId);
      const filtered = current.filter((c) => c.id !== item.id);
      const updated = [item, ...filtered].slice(0, MAX_ITEMS);
      localStorage.setItem(storageKey(userId), JSON.stringify(updated));
    } catch {
      // ignore
    }
  },

  remove(userId: string, id: string): void {
    try {
      const current = this.list(userId);
      const updated = current.filter((c) => c.id !== id);
      localStorage.setItem(storageKey(userId), JSON.stringify(updated));
    } catch {
      // ignore
    }
  },

  clear(): void {
    try {
      // Remove all local conversation data on a session boundary.
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key?.startsWith(`${STORAGE_KEY}:`)) localStorage.removeItem(key);
      }
      this.discardLegacy();
    } catch {
      // ignore
    }
  },
};
