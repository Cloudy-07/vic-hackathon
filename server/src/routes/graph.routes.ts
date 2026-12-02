import { Router } from 'express';
import { requireSynapseReady } from '../middleware/auth';
import { getFullKnowledgeGraph } from '../services/graph.service';

const router = Router();
router.use(requireSynapseReady);

// GET /api/graph — Feature E: Mentorship Knowledge Graph powered by SynapseBase Property Graph
router.get('/', async (_req, res) => {
  try {
    const graph = await getFullKnowledgeGraph();
    res.json(graph);
  } catch (err) {
    res.status(500).json({ error: 'GRAPH_QUERY_FAILED', message: (err as Error).message });
  }
});

export default router;
