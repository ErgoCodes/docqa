import { beforeEach, describe, expect, it } from 'vitest';
import { recentConversationsStore } from './recent-conversations-store';

describe('recentConversationsStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns empty array when storage is empty', () => {
    expect(recentConversationsStore.list('u1')).toEqual([]);
  });

  it('adds and prepends recent conversations without duplicating', () => {
    recentConversationsStore.addOrUpdate('u1', {
      id: 'c1',
      title: 'First chat',
      documentIds: ['d1'],
      updatedAt: '2026-09-20',
    });
    recentConversationsStore.addOrUpdate('u1', {
      id: 'c2',
      title: 'Second chat',
      documentIds: ['d2'],
      updatedAt: '2026-09-21',
    });

    const list = recentConversationsStore.list('u1');
    expect(list.length).toBe(2);
    expect(list[0]?.id).toBe('c2');
    expect(list[1]?.id).toBe('c1');

    // Updating c1 moves it to the top
    recentConversationsStore.addOrUpdate('u1', {
      id: 'c1',
      title: 'Updated first chat',
      documentIds: ['d1'],
      updatedAt: '2026-09-22',
    });

    const updatedList = recentConversationsStore.list('u1');
    expect(updatedList.length).toBe(2);
    expect(updatedList[0]?.id).toBe('c1');
    expect(updatedList[0]?.title).toBe('Updated first chat');
  });

  it('removes conversation by id', () => {
    recentConversationsStore.addOrUpdate('u1', {
      id: 'c1',
      title: 'First chat',
      documentIds: [],
      updatedAt: '2026-09-20',
    });
    recentConversationsStore.remove('u1', 'c1');
    expect(recentConversationsStore.list('u1')).toEqual([]);
  });
  it('isolates histories by account and purges them on session change', () => {
    recentConversationsStore.addOrUpdate('u1', {
      id: 'private', title: 'Private question', documentIds: ['d1'], updatedAt: '2026-09-20',
    });
    expect(recentConversationsStore.list('u2')).toEqual([]);
    expect(recentConversationsStore.list('u1')).toHaveLength(1);
    recentConversationsStore.clear();
    expect(recentConversationsStore.list('u1')).toEqual([]);
  });

  it('discards legacy history with no verified owner', () => {
    localStorage.setItem('docqa.recent_conversations.v1', '[{"title":"private"}]');
    expect(recentConversationsStore.list('u2')).toEqual([]);
    recentConversationsStore.discardLegacy();
    expect(localStorage.getItem('docqa.recent_conversations.v1')).toBeNull();
  });
});
