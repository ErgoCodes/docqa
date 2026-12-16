import type { Binary, Db } from 'mongodb';
import type { ObjectStorage } from '../interfaces/object-storage.js';

interface StoredPdf {
  _id: string;
  data: Binary;
}

export function createMongoObjectStorage(db: Db): ObjectStorage {
  const files = db.collection<StoredPdf>('pdfFiles');
  return {
    getObject: async (key) => {
      const file = await files.findOne({ _id: key });
      if (!file) throw new Error('PDF not found in object storage');
      return Buffer.from(file.data.value());
    },
  };
}
