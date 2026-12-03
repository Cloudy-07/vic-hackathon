import { Router } from 'express';
import path from 'node:path';
import { env } from '../config/env';
import { requireSynapseReady } from '../middleware/auth';
import { getSynapseClient, isSynapseStatus } from '../synapse/client';

const router = Router();
router.use(requireSynapseReady);

// GET /api/files/* — Stream object stored in SynapseOCS (supports encoded %2F or nested slashes)
router.get('/*', async (req, res) => {
  try {
    const rawPath = String(req.path || '').replace(/^\/+/, '');
    const key = decodeURIComponent(rawPath).replace(/^\/+/, '');
    if (!key || key.includes('..')) {
      res.status(400).json({ error: 'INVALID_KEY', message: 'Đường dẫn tệp không hợp lệ.' });
      return;
    }

    const ocs = getSynapseClient().ocs;

    if (req.query.presign === '1') {
      const signed = await ocs.presign(env.synapse.ocsBucket, key, { method: 'GET', expiresIn: 900 });
      res.json(signed);
      return;
    }

    const meta = await ocs.headObject(env.synapse.ocsBucket, key).catch(() => null);
    const bytes = await ocs.getObject(env.synapse.ocsBucket, key);
    const fileName = path.basename(key).replace(/["\r\n]/g, '_');
    const contentType = key.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : meta?.contentType || 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(Buffer.from(bytes));
  } catch (err) {
    if (isSynapseStatus(err, 404)) {
      res.status(404).json({ error: 'FILE_NOT_FOUND', message: 'Không tìm thấy tệp trên SynapseOCS.' });
      return;
    }
    res.status(500).json({ error: 'FILE_FETCH_FAILED', message: (err as Error).message });
  }
});

export default router;
