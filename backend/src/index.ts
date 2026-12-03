import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import { env } from './config/env';
import adminRoutes from './routes/admin.routes';
import authRoutes from './routes/auth.routes';
import bookingsRoutes from './routes/bookings.routes';
import filesRoutes from './routes/files.routes';
import graphRoutes from './routes/graph.routes';
import mentorsRoutes from './routes/mentors.routes';
import roadmapsRoutes from './routes/roadmaps.routes';
import sosRoutes from './routes/sos.routes';
import systemRoutes from './routes/system.routes';
import { bootstrapSynapseInfrastructure } from './synapse/bootstrap';
import { startSynapseStreamTailer } from './synapse/realtime';
import { startRoadmapReminderWorker, startSosDispatchMonitor } from './synapse/workers';

const app = express();

app.use(
  cors({
    origin: [
      env.clientUrl,
      'http://localhost:5175',
      'http://127.0.0.1:5175',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ],
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));

// Health check for local runner
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'unimentor-api', time: new Date().toISOString() });
});

// Mount API routes
app.use('/api/system', systemRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/mentors', mentorsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/sos', sosRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/roadmaps', roadmapsRoutes);
app.use('/api/graph', graphRoutes);
app.use('/api/files', filesRoutes);

// Serve built client bundle in production mode if present
const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
if (fs.existsSync(frontendDistDir)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

// Global error handler (never crash during live Hackathon demo!)
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Tệp đính kèm vượt quá dung lượng tối đa cho phép (8 MB).'
        : `Lỗi tải tệp lên: ${err.message}`;
    res.status(400).json({ error: 'UPLOAD_ERROR', message: msg });
    return;
  }
  console.error('[Unimentor API Error]', err);
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: err?.message || 'Đã có lỗi ngoài ý muốn xảy ra.',
  });
});

async function start() {
  app.listen(env.port, () => {
    console.log(`\n🌿 Unimentor API đang chạy tại http://localhost:${env.port}`);
    console.log(`   SynapseOne Gateway: ${env.synapse.baseUrl}`);
  });

  // Bootstrap SynapseOne resources (collections, OCS bucket, stream topics, queue, workflow)
  const boot = await bootstrapSynapseInfrastructure();
  if (boot.ready) {
    console.log(
      `✅ Đã kết nối & khởi tạo hạ tầng SynapseOne (${boot.collections.length} Base collections, bucket "${boot.bucket}", ${boot.topics.length} Stream topics, ${boot.queues.length} Queue).`
    );
    if (boot.warnings.length > 0) {
      console.log('   Lưu ý bootstrap:', boot.warnings.slice(0, 3).join(' | '));
    }
    startSynapseStreamTailer();
    startRoadmapReminderWorker();
    startSosDispatchMonitor();
  } else {
    console.warn(`⚠️  Chưa kết nối được SynapseOne: ${boot.warnings[0]}`);
    console.warn('   Vui lòng cập nhật SYNAPSEONE_API_KEY trong .env ở thư mục gốc rồi khởi động lại hoặc chọn "Thử kết nối lại" trên giao diện.');
  }
}

start();
