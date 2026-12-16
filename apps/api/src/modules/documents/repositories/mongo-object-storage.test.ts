import { Binary, type Db } from 'mongodb';
import { describe, expect, it, vi } from 'vitest';
import { createMongoObjectStorage } from './mongo-object-storage.js';

describe('Mongo PDF storage', () => {
  it('stores binary data under the exact opaque key and deletes idempotently', async () => {
    const insertOne = vi.fn().mockResolvedValue({});
    const deleteOne = vi.fn().mockResolvedValue({ deletedCount: 0 });
    const db = { collection: vi.fn().mockReturnValue({ insertOne, deleteOne }) } as unknown as Db;
    const storage = createMongoObjectStorage(db);
    const bytes = Buffer.from([0, 1, 255]);
    await storage.putObject('user/file.pdf', bytes, 'application/pdf');
    expect(insertOne).toHaveBeenCalledWith({
      _id: 'user/file.pdf', data: new Binary(bytes), contentType: 'application/pdf',
    });
    await storage.deleteObject('user/file.pdf');
    expect(deleteOne).toHaveBeenCalledWith({ _id: 'user/file.pdf' });
  });
});
