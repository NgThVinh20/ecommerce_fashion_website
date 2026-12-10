import { Router } from 'express';
import swaggerUi from 'swagger-ui-express';
import { buildOpenApiDocument } from './openapi';

// /api-docs: giao diện Swagger UI; /api-docs/openapi.json: tài liệu dạng JSON (import được vào Postman)
const document = buildOpenApiDocument();

export const docsRoutes = Router();
docsRoutes.get('/openapi.json', (_req, res) => { res.json(document); });
docsRoutes.use('/', swaggerUi.serve, swaggerUi.setup(document, {
  customSiteTitle: 'API sàn thời trang',
  swaggerOptions: { persistAuthorization: true, docExpansion: 'none', tagsSorter: undefined, operationsSorter: undefined },
}));
