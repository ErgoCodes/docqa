import { MongoServerError, type Db } from 'mongodb';
import { describe, expect, it, vi } from 'vitest';
import { createDemoQuota } from './mongo-demo-quota.js';

describe('Mongo demo quota', () => {
  it('consumes a budget atomically', async () => {
    const updateOne = vi.fn().mockResolvedValue({ modifiedCount: 0, upsertedCount: 1 });
    const db = { collection: vi.fn().mockReturnValue({ updateOne }) } as unknown as Db;
    await expect(createDemoQuota(db).consume('uploads', 40)).resolves.toBe(true);
    expect(updateOne).toHaveBeenCalledWith({ _id: 'uploads', count: { $lt: 40 } }, { $inc: { count: 1 } }, { upsert: true });
  });

  it('rejects an exhausted budget after a duplicate-key collision', async () => {
    const updateOne = vi.fn()
      .mockRejectedValueOnce(new MongoServerError({ code: 11000, message: 'duplicate' }))
      .mockResolvedValueOnce({ modifiedCount: 0 });
    const db = { collection: vi.fn().mockReturnValue({ updateOne }) } as unknown as Db;
    await expect(createDemoQuota(db).consume('uploads', 40)).resolves.toBe(false);
  });
});
