import { Binary, type Db } from 'mongodb';
import type { ObjectStorage } from '../interfaces/object-storage.js';

interface StoredPdf {
  _id: string;
  data: Binary;
  contentType: string;
}

export function createMongoObjectStorage(db: Db): ObjectStorage {
  const files = db.collection<StoredPdf>('pdfFiles');
  return {
    putObject: async (key, data, contentType) => {
      await files.insertOne({ _id: key, data: new Binary(data), contentType });
    },
    deleteObject: async (key) => {
      await files.deleteOne({ _id: key });
    },
  };
}
