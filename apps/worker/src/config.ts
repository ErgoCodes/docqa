import { z } from 'zod';

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().startsWith('mongodb'),
  REDIS_URL: z.string().startsWith('redis'),
  STORAGE_PROVIDER: z.enum(['minio', 'mongo']).optional(),
  DEMO_MODE: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  MINIO_ENDPOINT: z.string().min(1),
  MINIO_PORT: z.coerce.number().int().positive(),
  MINIO_USE_SSL: z.enum(['true', 'false']).transform((v) => v === 'true'),
  MINIO_ROOT_USER: z.string().min(1),
  MINIO_ROOT_PASSWORD: z.string().min(1),
  MINIO_BUCKET: z.string().min(1),
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(2),
  VOYAGE_API_KEY: z.string().min(1),
  EMBEDDINGS_MODEL: z.string().min(1).default('voyage-3-lite'),
});

export type WorkerConfig = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  // MinIO is not contacted by the Mongo storage adapter. Preserve the original
  // strict MinIO validation for local deployments without requiring cloud secrets.
  const input = env.STORAGE_PROVIDER === 'mongo'
    ? { MINIO_ENDPOINT: 'unused', MINIO_PORT: '9000', MINIO_USE_SSL: 'false',
        MINIO_ROOT_USER: 'unused', MINIO_ROOT_PASSWORD: 'unused', MINIO_BUCKET: 'unused', ...env }
    : env;
  const result = configSchema.safeParse(input);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid configuration:\n${details}`);
  }

  return result.data;
}
