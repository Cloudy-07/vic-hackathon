import { COLLECTIONS, MAJORS } from '../config/constants';
import { getBase } from '../synapse/client';
import { UserDoc } from '../types/models';
import { listAllDocs } from '../utils/documents';

export interface KnowledgeGraphNode {
  id: string;
  labels: string[];
  generation: number;
  inDegree: number;
  outDegree: number;
  properties: {
    userId: string;
    name: string;
    studentId: string;
    cohort: string;
    majorCode: string;
    majorName: string;
    majorColor: string;
    role: string;
    isMentor: boolean;
    headline: string;
    skills: string[];
    sessionsCompleted: number;
    sosResolved: number;
    ratingAvg: number;
    avatarColor: string;
    avatarUrl?: string;
  };
}

export interface KnowledgeGraphEdge {
  id: string;
  from: string;
  to: string;
  type: string;
  properties: {
    topic?: string;
    sessions?: number;
    lastSessionAt?: string;
  };
}

export function toGraphNodePayload(user: UserDoc) {
  const majorInfo = MAJORS[user.majorCode] || MAJORS.IT;
  const isMentor = user.approvalStatus === 'APPROVED';
  return {
    id: user.id,
    labels: isMentor ? ['Student', 'Mentor'] : ['Student', 'Mentee'],
    properties: {
      userId: user.id,
      name: user.fullName,
      studentId: user.studentId,
      cohort: user.cohort,
      majorCode: user.majorCode,
      majorName: user.majorName || majorInfo.name,
      majorColor: majorInfo.color,
      role: user.role,
      isMentor,
      headline: user.headline || (isMentor ? `Mentor ${user.majorCode}` : `Sinh viên ${user.cohort}`),
      skills: (user.skills || []).slice(0, 6),
      sessionsCompleted: user.sessionsCompleted || 0,
      sosResolved: user.sosResolved || 0,
      ratingAvg: user.ratingAvg || 5,
      avatarColor: user.avatarColor || '#0A5C36',
      avatarUrl: user.avatarUrl,
    },
  };
}

/**
 * Syncs a user profile node into SynapseBase Property Graph (`unimentor_graph`).
 */
export async function syncUserGraphNode(user: UserDoc): Promise<void> {
  if (user.role === 'ADMIN' && user.approvalStatus !== 'APPROVED') return;
  try {
    await getBase().graphUpsertNodes(COLLECTIONS.GRAPH, [toGraphNodePayload(user)]);
  } catch (err) {
    console.warn('[SynapseBase Graph] syncUserGraphNode warning:', (err as Error).message);
  }
}

/**
 * Records a directed MENTORED relationship in SynapseBase Property Graph.
 * Automatically ensures both Mentor and Mentee nodes exist first.
 */
export async function recordMentorshipEdge(
  mentor: UserDoc,
  mentee: UserDoc,
  opts?: { topic?: string; sessions?: number }
): Promise<void> {
  const base = getBase();
  try {
    await base.graphUpsertNodes(COLLECTIONS.GRAPH, [
      toGraphNodePayload(mentor),
      toGraphNodePayload(mentee),
    ]);

    await base.graphUpsertEdges(COLLECTIONS.GRAPH, [
      {
        from: mentor.id,
        to: mentee.id,
        type: 'MENTORED',
        properties: {
          topic: opts?.topic || mentor.skills?.[0] || 'Mentorship 1-1',
          sessions: opts?.sessions ?? 1,
          lastSessionAt: new Date().toISOString(),
        },
      },
    ]);
  } catch (err) {
    console.warn('[SynapseBase Graph] recordMentorshipEdge warning:', (err as Error).message);
  }
}

/**
 * Queries the complete Mentorship Knowledge Graph directly from SynapseBase Property Graph,
 * enriches with generation depth (F0 -> F1 -> F2 -> ...), and returns stats.
 */
export async function getFullKnowledgeGraph(): Promise<{
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
  stats: {
    totalNodes: number;
    totalEdges: number;
    mentorCount: number;
    maxGeneration: number;
    source: string;
  };
}> {
  const base = getBase();
  const users = (await listAllDocs<UserDoc>(COLLECTIONS.USERS))
    .map((u) => u.data)
    .filter((u) => u.role !== 'ADMIN' || u.approvalStatus === 'APPROVED');

  const userMap = new Map(users.map((u) => [u.id, u]));
  const startIds = users.map((u) => u.id);

  let rawNodes: Array<{ id: string; labels?: string[]; properties?: Record<string, unknown> }> = [];
  let rawEdges: Array<{
    id?: string;
    from?: string;
    to?: string;
    source?: string;
    target?: string;
    type?: string;
    properties?: Record<string, unknown>;
  }> = [];

  if (startIds.length > 0) {
    try {
      const queried = await base.graphQuery(COLLECTIONS.GRAPH, {
        start: startIds,
        depth: 5,
        edgeTypes: ['MENTORED'],
        limit: 500,
      });
      rawNodes = (queried?.nodes || []) as typeof rawNodes;
      rawEdges = (queried?.edges || []) as typeof rawEdges;
    } catch (err) {
      console.warn('[SynapseBase Graph] graphQuery fallback:', (err as Error).message);
    }
  }

  // Merge graph nodes with latest user properties so counts/skills are always live
  const nodeMap = new Map<string, KnowledgeGraphNode>();

  for (const rn of rawNodes) {
    const id = String(rn.id || '');
    if (!id) continue;
    const latestUser = userMap.get(id);
    const props = latestUser
      ? toGraphNodePayload(latestUser).properties
      : ({
          userId: id,
          name: String(rn.properties?.name || id),
          studentId: String(rn.properties?.studentId || ''),
          cohort: String(rn.properties?.cohort || 'K23'),
          majorCode: String(rn.properties?.majorCode || 'IT'),
          majorName: String(rn.properties?.majorName || MAJORS.IT.name),
          majorColor: String(rn.properties?.majorColor || '#0A5C36'),
          role: String(rn.properties?.role || 'MEMBER'),
          isMentor: Boolean(rn.properties?.isMentor),
          headline: String(rn.properties?.headline || ''),
          skills: Array.isArray(rn.properties?.skills) ? (rn.properties?.skills as string[]) : [],
          sessionsCompleted: Number(rn.properties?.sessionsCompleted || 0),
          sosResolved: Number(rn.properties?.sosResolved || 0),
          ratingAvg: Number(rn.properties?.ratingAvg || 5),
          avatarColor: String(rn.properties?.avatarColor || '#0A5C36'),
        });

    nodeMap.set(id, {
      id,
      labels: rn.labels || (props.isMentor ? ['Student', 'Mentor'] : ['Student', 'Mentee']),
      generation: 0,
      inDegree: 0,
      outDegree: 0,
      properties: props,
    });
  }

  // Also include approved mentors who might not have edges yet
  for (const user of users) {
    if (!nodeMap.has(user.id) && user.approvalStatus === 'APPROVED') {
      const payload = toGraphNodePayload(user);
      nodeMap.set(user.id, {
        id: user.id,
        labels: payload.labels,
        generation: 0,
        inDegree: 0,
        outDegree: 0,
        properties: payload.properties,
      });
    }
  }

  // Normalize & deduplicate directed edges
  const edgeMap = new Map<string, KnowledgeGraphEdge>();
  for (const re of rawEdges) {
    const from = String(re.from || re.source || '');
    const to = String(re.to || re.target || '');
    if (!from || !to || from === to) continue;
    if (!nodeMap.has(from) || !nodeMap.has(to)) continue;
    const key = `${from}->${to}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        id: re.id || key,
        from,
        to,
        type: re.type || 'MENTORED',
        properties: (re.properties || {}) as KnowledgeGraphEdge['properties'],
      });
    }
  }

  const edges = Array.from(edgeMap.values());
  const childrenMap = new Map<string, string[]>();

  for (const e of edges) {
    const fromNode = nodeMap.get(e.from);
    const toNode = nodeMap.get(e.to);
    if (fromNode) fromNode.outDegree += 1;
    if (toNode) toNode.inDegree += 1;
    const list = childrenMap.get(e.from) || [];
    list.push(e.to);
    childrenMap.set(e.from, list);
  }

  // Compute generation level (F0 = root mentors with inDegree 0) via BFS
  const queue: string[] = [];
  const visited = new Set<string>();

  for (const node of nodeMap.values()) {
    if (node.inDegree === 0) {
      node.generation = 0;
      queue.push(node.id);
      visited.add(node.id);
    }
  }

  let maxGeneration = 0;
  while (queue.length > 0) {
    const currId = queue.shift()!;
    const curr = nodeMap.get(currId)!;
    for (const childId of childrenMap.get(currId) || []) {
      const child = nodeMap.get(childId);
      if (!child) continue;
      if (!visited.has(childId)) {
        visited.add(childId);
        child.generation = curr.generation + 1;
        maxGeneration = Math.max(maxGeneration, child.generation);
        queue.push(childId);
      }
    }
  }

  const nodes = Array.from(nodeMap.values());
  let graphStatsCount = { nodes: nodes.length, edges: edges.length };
  try {
    graphStatsCount = await base.graphStats(COLLECTIONS.GRAPH);
  } catch {
    // Use computed counts
  }

  return {
    nodes,
    edges,
    stats: {
      totalNodes: Math.max(nodes.length, graphStatsCount.nodes || 0),
      totalEdges: Math.max(edges.length, graphStatsCount.edges || 0),
      mentorCount: nodes.filter((n) => n.properties.isMentor).length,
      maxGeneration,
      source: 'SynapseBase Property Graph (unimentor_graph)',
    },
  };
}
