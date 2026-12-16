import { MongoServerError, type Db } from 'mongodb';
import type { DemoQuota } from '../interfaces/demo-quota.js';

interface Counter {
  _id: string;
  count: number;
}

// Lifetime budgets live in Mongo, not the ephemeral queue/cache.
export function createDemoQuota(db: Db): DemoQuota {
  const counters = db.collection<Counter>('demoQuotas');
  return {
    consume: async (key, limit) => {
      try {
        const result = await counters.updateOne(
          { _id: key, count: { $lt: limit } },
          { $inc: { count: 1 } },
          { upsert: true },
        );
        return result.modifiedCount === 1 || result.upsertedCount === 1;
      } catch (error) {
        // An exhausted counter (or a simultaneous first insert) can conflict
        // on its unique _id. Retry atomically without creating a second counter.
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        const result = await counters.updateOne(
          { _id: key, count: { $lt: limit } },
          { $inc: { count: 1 } },
        );
        return result.modifiedCount === 1;
      }
    },
  };
}
