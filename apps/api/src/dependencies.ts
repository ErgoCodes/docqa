import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { connectMongo } from './db/mongo.js';
import { ensureIndexes } from './db/indexes.js';
import { connectMinio, ensureBucket } from './storage/minio.js';
import type { AppConfig } from './config.js';
import type { PasswordHasher } from './modules/auth/interfaces/password-hasher.js';
import type { RefreshTokenRepository } from './modules/auth/interfaces/refresh-token.repository.js';
import type { UserRepository } from './modules/auth/interfaces/user.repository.js';
import { createMongoRefreshTokenRepository } from './modules/auth/repositories/mongo-refresh-token.repository.js';
import { createMongoUserRepository } from './modules/auth/repositories/mongo-user.repository.js';
import { createArgon2Hasher } from './modules/auth/utils/password-hasher.js';
import type { ResponseCache } from './modules/cache/interfaces/response-cache.js';
import { createRedisResponseCache } from './modules/cache/repositories/redis-response-cache.js';
import type { ChunkDeleter } from './modules/chunks/interfaces/chunk-deleter.js';
import type { ChunkReader } from './modules/chunks/interfaces/chunk-reader.js';
import type { ChunkSearcher } from './modules/chunks/interfaces/chunk-searcher.js';
import { createMongoChunkDeleter } from './modules/chunks/repositories/mongo-chunk-deleter.js';
import { createMongoChunkReader } from './modules/chunks/repositories/mongo-chunk-reader.js';
import { createMongoChunkSearcher } from './modules/chunks/repositories/mongo-chunk-searcher.js';
import type { ConversationRepository } from './modules/conversations/interfaces/conversation.repository.js';
import { createMongoConversationRepository } from './modules/conversations/repositories/mongo-conversation.repository.js';
import type { DocumentRepository } from './modules/documents/interfaces/document.repository.js';
import type { IngestionQueue } from './modules/documents/interfaces/ingestion-queue.js';
import type { ObjectStorage } from './modules/documents/interfaces/object-storage.js';
import {
  INGESTION_QUEUE_NAME,
  createBullmqIngestionQueue,
} from './modules/documents/repositories/bullmq-ingestion-queue.js';
import { createMongoObjectStorage } from './modules/documents/repositories/mongo-object-storage.js';
import type { DemoQuota } from './modules/rate-limit/interfaces/demo-quota.js';
import { createDemoQuota } from './modules/rate-limit/repositories/mongo-demo-quota.js';
import { createMinioObjectStorage } from './modules/documents/repositories/minio-object-storage.js';
import { createMongoDocumentRepository } from './modules/documents/repositories/mongo-document.repository.js';
import type { EmbeddingsProvider } from './modules/embeddings/interfaces/embeddings-provider.js';
import { createVoyageEmbeddingsProvider } from './modules/embeddings/repositories/voyage-embeddings.provider.js';
import type { LlmProvider } from './modules/llm/interfaces/llm-provider.js';
import { createGroqLlmProvider } from './modules/llm/repositories/groq-llm.provider.js';
import type { RateLimiter } from './modules/rate-limit/interfaces/rate-limiter.js';
import { createRedisRateLimiter } from './modules/rate-limit/repositories/redis-rate-limiter.js';

export interface AppDependencies {
  users: UserRepository;
  refreshTokens: RefreshTokenRepository;
  documents: DocumentRepository;
  conversations: ConversationRepository;
  objectStorage: ObjectStorage;
  ingestionQueue: IngestionQueue;
  chunkDeleter: ChunkDeleter;
  chunkReader: ChunkReader;
  chunkSearcher: ChunkSearcher;
  embeddingsProvider: EmbeddingsProvider;
  llmProvider: LlmProvider;
  responseCache: ResponseCache;
  questionRateLimiter: RateLimiter;
  hasher: PasswordHasher;
  demoQuota?: DemoQuota;
  close: () => Promise<void>;
}

export async function createAppDependencies(config: AppConfig): Promise<AppDependencies> {
  const { client, db } = await connectMongo(config.MONGODB_URI);
  await ensureIndexes(db);

  let objectStorage: ObjectStorage;
  if (config.STORAGE_PROVIDER === 'mongo') {
    objectStorage = createMongoObjectStorage(db);
  } else {
    const minioClient = connectMinio(config);
    await ensureBucket(minioClient, config.MINIO_BUCKET);
    objectStorage = createMinioObjectStorage(minioClient, config.MINIO_BUCKET);
  }

  const redisConnection = new Redis(config.REDIS_URL, { maxRetriesPerRequest: null });
  const bullmqQueue = new Queue(INGESTION_QUEUE_NAME, { connection: redisConnection });

  return {
    users: createMongoUserRepository(db),
    refreshTokens: createMongoRefreshTokenRepository(db),
    documents: createMongoDocumentRepository(db),
    conversations: createMongoConversationRepository(db),
    objectStorage,
    demoQuota: config.DEMO_MODE ? createDemoQuota(db) : undefined,
    ingestionQueue: createBullmqIngestionQueue(bullmqQueue),
    chunkDeleter: createMongoChunkDeleter(db),
    chunkReader: createMongoChunkReader(db),
    chunkSearcher: createMongoChunkSearcher(db),
    embeddingsProvider: createVoyageEmbeddingsProvider({
      apiKey: config.VOYAGE_API_KEY,
      model: config.EMBEDDINGS_MODEL,
    }),
    llmProvider: createGroqLlmProvider({
      apiKey: config.GROQ_API_KEY,
      model: config.GROQ_MODEL,
    }),
    responseCache: createRedisResponseCache(redisConnection),
    questionRateLimiter: createRedisRateLimiter(redisConnection, {
      limit: config.RATE_LIMIT_QUESTIONS_PER_MINUTE,
      windowSeconds: 60,
    }),
    hasher: createArgon2Hasher({
      memoryCost: config.ARGON2_MEMORY_COST,
      timeCost: config.ARGON2_TIME_COST,
      parallelism: config.ARGON2_PARALLELISM,
    }),
    close: async () => {
      await Promise.all([client.close(), bullmqQueue.close(), redisConnection.quit()]);
    },
  };
}
