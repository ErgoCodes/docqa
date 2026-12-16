import type { FastifyInstance } from 'fastify';
import { AppError } from '../errors.js';
import type { DemoQuota } from '../modules/rate-limit/interfaces/demo-quota.js';

export function registerDemoLimits(app: FastifyInstance, quota: DemoQuota): void {
  app.addHook('preHandler', async (request, reply) => {
    if (request.method !== 'POST') return;
    const route = request.routeOptions.url;
    const day = new Date().toISOString().slice(0, 10);
    let budget: [string, number] | undefined;

    if (route === '/auth/register') budget = ['registrations', 30];
    if (route === '/auth/login') budget = [`login:${day}`, 150];
    if (route === '/auth/refresh') budget = [`refresh:${day}`, 300];
    if (route === '/documents') budget = ['uploads', 40];
    if (route === '/conversations') budget = ['conversations', 150];
    if (route === '/conversations/:id/messages') budget = [`questions:${day}`, 30];

    if (!budget) return;
    if (route === '/documents' || route?.startsWith('/conversations')) {
      await app.authenticate(request, reply);
    }
    const allowed = await quota.consume(...budget);
    const conversationAllowed = route !== '/conversations/:id/messages' || !allowed
      || await quota.consume(`conversation-questions:${(request.params as { id: string }).id}`, 30);
    if (!allowed || !conversationAllowed) {
      throw new AppError({
        code: 'RATE_LIMIT_EXCEEDED',
        statusCode: 429,
        message: 'Demo usage limit reached. Please try again later or contact the maintainer.',
      });
    }
  });
}
