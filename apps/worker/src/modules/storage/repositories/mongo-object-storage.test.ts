import { Binary, type Db } from 'mongodb';
import { describe, expect, it, vi } from 'vitest';
import { createMongoObjectStorage } from './mongo-object-storage.js';

describe('Mongo PDF storage reader', () => {
  it('downloads bytes using the exact key and rejects missing files', async () => {
    const bytes = Buffer.from([0, 1, 255]);
    const findOne = vi.fn().mockResolvedValueOnce({ data: new Binary(bytes) }).mockResolvedValueOnce(null);
    const db = { collection: vi.fn().mockReturnValue({ findOne }) } as unknown as Db;
    const storage = createMongoObjectStorage(db);
    await expect(storage.getObject('user/file.pdf')).resolves.toEqual(bytes);
    expect(findOne).toHaveBeenCalledWith({ _id: 'user/file.pdf' });
    await expect(storage.getObject('other/file.pdf')).rejects.toThrow('PDF not found');
  });
});
