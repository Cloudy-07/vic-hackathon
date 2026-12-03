import { Router } from 'express';
import { COLLECTIONS } from '../config/constants';
import { AuthedRequest, requireAuth, requireSynapseReady } from '../middleware/auth';
import { RoadmapDoc } from '../types/models';
import { getDocOrNull, listAllDocs, saveDoc } from '../utils/documents';

const router = Router();
router.use(requireSynapseReady, requireAuth);

// GET /api/roadmaps — List Auto-Roadmaps for current user (as Mentee or created as Mentor)
router.get('/', async (req: AuthedRequest, res) => {
  try {
    const all = (await listAllDocs<RoadmapDoc>(COLLECTIONS.ROADMAPS))
      .map((w) => w.data)
      .filter((r) => r.menteeId === req.user!.id || r.mentorId === req.user!.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({
      roadmaps: all,
      myLearningRoadmaps: all.filter((r) => r.menteeId === req.user!.id),
      mentoredRoadmaps: all.filter((r) => r.mentorId === req.user!.id),
    });
  } catch (err) {
    res.status(500).json({ error: 'LIST_ROADMAPS_FAILED', message: (err as Error).message });
  }
});

// PATCH /api/roadmaps/:id/items/:itemId — Toggle task completion in Auto-Roadmap checklist
router.patch('/:id/items/:itemId', async (req: AuthedRequest, res) => {
  try {
    const wrap = await getDocOrNull<RoadmapDoc>(COLLECTIONS.ROADMAPS, String(req.params.id));
    if (!wrap?.data) {
      res.status(404).json({ error: 'ROADMAP_NOT_FOUND', message: 'Không tìm thấy lộ trình học tập.' });
      return;
    }
    const roadmap = wrap.data;
    if (roadmap.menteeId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Chỉ học viên sở hữu lộ trình mới có thể đánh dấu hoàn thành.' });
      return;
    }

    const completed = Boolean(req.body?.completed);
    const now = new Date().toISOString();
    const updatedItems = (roadmap.items || []).map((item) =>
      item.id === req.params.itemId
        ? { ...item, completed, completedAt: completed ? now : undefined }
        : item
    );

    const updated: RoadmapDoc = {
      ...roadmap,
      items: updatedItems,
      updatedAt: now,
    };

    await saveDoc(COLLECTIONS.ROADMAPS, roadmap.id, updated as unknown as Record<string, unknown>);
    res.json({ roadmap: updated });
  } catch (err) {
    res.status(500).json({ error: 'TOGGLE_ROADMAP_ITEM_FAILED', message: (err as Error).message });
  }
});

export default router;
