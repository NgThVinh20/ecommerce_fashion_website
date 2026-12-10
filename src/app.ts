
import express from 'express';
import { errorHandler, notFound } from './middlewares/errorHandler';
import { apiRoutes } from './routes';
import { env } from './config/env';
import { docsRoutes } from './docs/docs.routes';
export const app = express();


app.use(express.json());


app.get('/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});
app.use('/api/v1', apiRoutes);

// Tài liệu API (Swagger) chỉ bật khi phát triển, không lộ ra khi chạy production
if (env.NODE_ENV !== 'production') app.use('/api-docs', docsRoutes);


app.use(notFound);
app.use(errorHandler);
