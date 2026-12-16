import type { FastifyPluginAsync } from 'fastify';
import { AppError } from '../../../errors.js';
import {
  documentIdParamsSchema,
  documentListResponseSchema,
  documentResponseSchema,
} from '../schemas/document.schemas.js';
import type { DocumentService } from '../services/document.service.js';
import { DocumentErrors } from '../types/document-errors.js';

export interface DocumentRoutesOptions {
  service: DocumentService;
  demoMode?: boolean;
}

export const registerDocumentRoutes: FastifyPluginAsync<DocumentRoutesOptions> = (app, { service, demoMode }) => {
  const fileTooLarge = demoMode ? { ...DocumentErrors.FILE_TOO_LARGE, message: 'El archivo no puede superar los 2 MB en la demo' } : DocumentErrors.FILE_TOO_LARGE;
  app.post('/documents', { preHandler: app.authenticate }, async (request, reply) => {
    let data;
    try {
      data = await request.file();
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        (('code' in err && (err as { code: string }).code === 'FST_REQ_FILE_TOO_LARGE') ||
          ('statusCode' in err && (err as { statusCode: number }).statusCode === 413))
      ) {
        throw new AppError(fileTooLarge);
      }
      throw err;
    }

    if (!data) {
      throw new AppError({
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        message: 'Debes adjuntar un archivo PDF',
      });
    }

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        (('code' in err && (err as { code: string }).code === 'FST_REQ_FILE_TOO_LARGE') ||
          ('statusCode' in err && (err as { statusCode: number }).statusCode === 413))
      ) {
        throw new AppError(fileTooLarge);
      }
      throw err;
    }

    if (data.file.truncated) {
      throw new AppError(fileTooLarge);
    }

    const result = await service.upload({
      userId: request.user.sub,
      filename: data.filename,
      buffer,
    });

    void reply.status(201);
    return documentResponseSchema.parse(result);
  });

  app.get('/documents', { preHandler: app.authenticate }, async (request) => {
    const documents = await service.list(request.user.sub);
    return documentListResponseSchema.parse(documents);
  });

  app.get('/documents/:id', { preHandler: app.authenticate }, async (request) => {
    const params = documentIdParamsSchema.parse(request.params);
    const document = await service.getById(params.id, request.user.sub);
    return documentResponseSchema.parse(document);
  });

  app.delete('/documents/:id', { preHandler: app.authenticate }, async (request, reply) => {
    const params = documentIdParamsSchema.parse(request.params);
    await service.remove(params.id, request.user.sub);
    void reply.status(204);
    return reply.send();
  });

  return Promise.resolve();
};
