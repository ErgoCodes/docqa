import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { AppConfig } from './config.js';
import type { AppDependencies } from './dependencies.js';
import { registerAuthRoutes } from './modules/auth/routes/auth.routes.js';
import { createAuthService } from './modules/auth/services/auth.service.js';
import { registerChunkRoutes } from './modules/chunks/routes/chunk.routes.js';
import { createGetChunkService } from './modules/chunks/services/get-chunk.service.js';
import { createSearchChunksService } from './modules/chunks/services/search-chunks.service.js';
import { registerConversationRoutes } from './modules/conversations/routes/conversation.routes.js';
import { createConversationService } from './modules/conversations/services/conversation.service.js';
import { registerDocumentRoutes } from './modules/documents/routes/document.routes.js';
import { createDocumentService } from './modules/documents/services/document.service.js';
import { registerHealthRoutes } from './modules/health/routes/health.routes.js';
import { registerAuth } from './plugins/auth.js';
import { registerDemoLimits } from './plugins/demo-limits.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerMultipart } from './plugins/multipart.js';
import { createLoggerOptions, registerSecurity } from './plugins/security.js';

export interface BuildServerOptions {
  config: AppConfig;
  dependencies: AppDependencies;
  loggerOptions?: FastifyServerOptions['logger'];
}

export async function buildServer(options: BuildServerOptions): Promise<FastifyInstance> {
  const { config, dependencies, loggerOptions } = options;
  const app = Fastify({ logger: loggerOptions ?? createLoggerOptions(config) });

  registerErrorHandler(app);
  await registerSecurity(app, config);
  await registerMultipart(app, config.DEMO_MODE ? 2 * 1024 * 1024 : undefined);
  await registerAuth(app, config);
  if (dependencies.demoQuota) registerDemoLimits(app, dependencies.demoQuota);

  const authService = createAuthService({
    users: dependencies.users,
    refreshTokens: dependencies.refreshTokens,
    hasher: dependencies.hasher,
    signAccessToken: (payload) => app.signAccessToken(payload),
    accessTokenTtlSeconds: config.ACCESS_TOKEN_TTL_SECONDS,
    refreshTokenTtlDays: config.REFRESH_TOKEN_TTL_DAYS,
    refreshFamilyMaxDays: config.REFRESH_FAMILY_MAX_DAYS,
  });

  const documentService = createDocumentService({
    documents: dependencies.documents,
    objectStorage: dependencies.objectStorage,
    ingestionQueue: dependencies.ingestionQueue,
    chunkDeleter: dependencies.chunkDeleter,
    responseCache: dependencies.responseCache,
    maxPdfPages: config.DEMO_MODE ? 10 : undefined,
  });

  const chunkService = createGetChunkService({ chunkReader: dependencies.chunkReader });

  const searchChunksService = createSearchChunksService({
    embeddingsProvider: dependencies.embeddingsProvider,
    chunkSearcher: dependencies.chunkSearcher,
  });

  const conversationService = createConversationService({
    conversations: dependencies.conversations,
    documents: dependencies.documents,
    searchChunks: searchChunksService,
    llmProvider: dependencies.llmProvider,
    responseCache: dependencies.responseCache,
  });

  await app.register(registerHealthRoutes);
  await app.register(registerAuthRoutes, { service: authService });
  await app.register(registerDocumentRoutes, { service: documentService, demoMode: config.DEMO_MODE });
  await app.register(registerChunkRoutes, { service: chunkService });
  await app.register(registerConversationRoutes, {
    service: conversationService,
    questionRateLimiter: dependencies.questionRateLimiter,
  });

  return app;
}
