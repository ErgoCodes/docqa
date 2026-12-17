import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '@/api/auth';
import { recentConversationsStore } from '@/conversations/recent-conversations-store';
import { AuthProvider, useAuth } from './AuthProvider';
import { tokenStore } from './token-store';

describe('AuthProvider session isolation', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('purges private query, mutation and conversation history when switching accounts', async () => {
    const queryClient = new QueryClient();
    tokenStore.write({ accessToken: 'access-a', refreshToken: 'refresh-a' });
    localStorage.setItem('docqa.user.v1', JSON.stringify({
      id: 'a', email: 'a@example.com', createdAt: '2026-09-20',
    }));
    localStorage.setItem('docqa.recent_conversations.v1', '[{"title":"legacy private question"}]');
    vi.spyOn(authApi, 'logout').mockResolvedValue(undefined);
    vi.spyOn(authApi, 'login').mockResolvedValue({
      user: { id: 'b', email: 'b@example.com', createdAt: '2026-09-20' },
      tokens: { accessToken: 'access-b', refreshToken: 'refresh-b', tokenType: 'Bearer', expiresIn: 60 },
    });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.user?.id).toBe('a');
    expect(localStorage.getItem('docqa.recent_conversations.v1')).toBeNull();

    queryClient.setQueryData(['conversation', 'private-a'], { messages: ['private answer'] });
    queryClient.setQueryData(['documents'], [{ title: 'private document' }]);
    queryClient.setQueryData(['chunk', 'chunk-a'], { text: 'private passage' });
    queryClient.getMutationCache().build(queryClient, { mutationKey: ['sendMessage', 'private-a'] });
    recentConversationsStore.addOrUpdate('a', {
      id: 'private-a', title: 'private question', documentIds: [], updatedAt: '2026-09-20',
    });

    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.isAuthenticated).toBe(false);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(queryClient.getMutationCache().getAll()).toHaveLength(0);
    expect(recentConversationsStore.list('a')).toEqual([]);

    await act(async () => {
      await result.current.login('b@example.com', 'password-b');
    });
    expect(result.current.user?.id).toBe('b');
    expect(queryClient.getQueryData(['conversation', 'private-a'])).toBeUndefined();
    expect(queryClient.getQueryData(['documents'])).toBeUndefined();
    expect(queryClient.getQueryData(['chunk', 'chunk-a'])).toBeUndefined();
    expect(recentConversationsStore.list('b')).toEqual([]);
  });
});
