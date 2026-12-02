import { COLLECTIONS, FASTSTORE_PREFIX } from '../config/constants';
import { env } from '../config/env';
import { getBase, getSynapseClient } from '../synapse/client';
import {
  BookingDoc,
  ChatMessageDoc,
  KnowledgeChunkDoc,
  PublicUser,
  RoadmapTaskItem,
  UserDoc,
  toPublicUser,
} from '../types/models';
import { newId, sha256Short } from '../utils/crypto';
import { chunkText, listAllDocs, saveDoc } from '../utils/documents';

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function safeParseJson<T>(raw: string): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // Try raw JSON first
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Try extracting fenced JSON block or first {...} / [...]
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim()) as T;
      } catch {
        // continue
      }
    }
    const objMatch = trimmed.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (objMatch?.[1]) {
      try {
        return JSON.parse(objMatch[1]) as T;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Generates embeddings via SynapseInference (`/v1/inference/embeddings`).
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  const cleaned = texts.map((t) => t.trim().slice(0, 2000)).filter(Boolean);
  if (cleaned.length === 0) return [];
  const res = await getSynapseClient().inference.embeddings(cleaned);
  return (res.data || []).sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

/**
 * Calls SynapseInference Chat Completions with 1 automatic retry for transient upstream hiccups
 * and generous max_tokens headroom for SynapseOne's reasoning LLM.
 */
async function callInferenceChat(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  opts: { temperature?: number; max_tokens?: number } = {}
): Promise<string> {
  const inference = getSynapseClient().inference;
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await inference.chat(messages, {
        ...(env.synapse.llmModel ? { model: env.synapse.llmModel } : {}),
        temperature: opts.temperature ?? 0.35,
        max_tokens: opts.max_tokens ?? 1600,
      });
      const content = res?.choices?.[0]?.message?.content?.trim() || '';
      if (content) return content;
    } catch (err) {
      lastErr = err;
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  if (lastErr) throw lastErr;
  return '';
}

/**
 * Indexes a Mentor's CV, study notes, and FAQ into SynapseBase (`unimentor_knowledge_chunks`)
 * with vector embeddings from SynapseInference, and updates the Mentor's profile embedding.
 */
export async function indexMentorKnowledge(
  user: UserDoc,
  rawKnowledgeText: string,
  sourceName = 'Hồ sơ & Ghi chú học tập'
): Promise<{ chunkCount: number; profileVectorDim: number }> {
  const client = getSynapseClient();

  // Build mentor profile text for AI Matching semantic vector
  const profileSummary = [
    `Mentor ${user.fullName} (${user.studentId} - ${user.cohort} - ${user.majorName})`,
    `Chức danh: ${user.headline}`,
    `Kỹ năng: ${(user.skills || []).join(', ')}`,
    `Kinh nghiệm: ${user.experience}`,
    `Giới thiệu: ${user.bio}`,
    `Tóm tắt tri thức: ${rawKnowledgeText.slice(0, 1200)}`,
  ].join('\n');

  const chunks = chunkText(
    rawKnowledgeText || `${user.headline}\n${user.experience}\nKỹ năng: ${(user.skills || []).join(', ')}\n${user.bio}`,
    520,
    80
  );

  const textsToEmbed = [profileSummary, ...chunks];
  let vectors: number[][] = [];
  try {
    vectors = await embedTexts(textsToEmbed);
  } catch (err) {
    console.warn('[SynapseInference] embeddings warning:', (err as Error).message);
  }

  const profileVector = vectors[0] || [];
  const chunkVectors = vectors.slice(1);

  // Update user's mentorEmbedding in SynapseBase
  const updatedUser: UserDoc = {
    ...user,
    knowledgeSummary: rawKnowledgeText.slice(0, 600),
    ...(profileVector.length > 0 ? { mentorEmbedding: profileVector } : {}),
    updatedAt: new Date().toISOString(),
  };
  await saveDoc(COLLECTIONS.USERS, user.id, updatedUser as unknown as Record<string, unknown>);

  // Save each knowledge chunk into SynapseBase with its vector
  const now = new Date().toISOString();
  for (let i = 0; i < chunks.length; i++) {
    const chunkId = `chk_${user.id}_${sha256Short(`${sourceName}:${i}:${chunks[i].slice(0, 40)}`)}`;
    const chunkDoc: KnowledgeChunkDoc = {
      id: chunkId,
      mentorId: user.id,
      mentorName: user.fullName,
      sourceName,
      chunkIndex: i,
      content: chunks[i],
      embedding: chunkVectors[i] || [],
      createdAt: now,
    };
    await saveDoc(COLLECTIONS.KNOWLEDGE_CHUNKS, chunkId, chunkDoc as unknown as Record<string, unknown>);
  }

  // Trigger SynapseSearch reindex (best-effort)
  try {
    await client.search.reindex([COLLECTIONS.USERS, COLLECTIONS.KNOWLEDGE_CHUNKS]);
  } catch {
    // Non-fatal if search service is still warming up
  }

  return { chunkCount: chunks.length, profileVectorDim: profileVector.length };
}

export interface MentorMatchRecommendation {
  mentor: PublicUser;
  matchScore: number;
  reason: string;
  sampleQuestions: string[];
  retrievalSignals: string[];
}

/**
 * Feature B1: AI Matching — Natural language need -> Top 3 Mentors + match reasons + 3 sample questions.
 * Uses SynapseInference Embeddings + SynapseBase Vector Search + SynapseSearch Hybrid + SynapseInference Chat + Faststore Cache.
 */
export async function matchTopMentors(
  needText: string,
  preferredMajor?: string
): Promise<{
  recommendations: MentorMatchRecommendation[];
  engineUsed: string[];
  cached: boolean;
}> {
  const client = getSynapseClient();
  const base = getBase();
  const engineUsed: string[] = [];

  const cacheKey = `${FASTSTORE_PREFIX.AI_CACHE}${sha256Short(`${needText.toLowerCase().trim()}|${preferredMajor || ''}`)}`;

  // 1. Check Faststore cache for instant repeat demo responses
  try {
    const cached = (await client.faststore.get(cacheKey)) as {
      value?: { recommendations: MentorMatchRecommendation[]; engineUsed: string[] };
    } | null;
    if (cached?.value?.recommendations?.length) {
      return { ...cached.value, cached: true };
    }
  } catch {
    // Cache miss
  }

  // 2. Load all approved mentors from SynapseBase
  const allUsers = (await listAllDocs<UserDoc>(COLLECTIONS.USERS)).map((w) => w.data);
  const approvedMentors = allUsers.filter(
    (u) => u.approvalStatus === 'APPROVED' && (!preferredMajor || u.majorCode === preferredMajor)
  );

  if (approvedMentors.length === 0) {
    return { recommendations: [], engineUsed: ['SynapseBase'], cached: false };
  }

  const scoreMap = new Map<string, { score: number; signals: Set<string> }>();
  for (const m of approvedMentors) {
    scoreMap.set(m.id, { score: 0.1, signals: new Set() });
  }

  // 3. Semantic Embedding + SynapseBase Vector Search
  let queryVector: number[] = [];
  try {
    const vecs = await embedTexts([needText]);
    queryVector = vecs[0] || [];
    if (queryVector.length > 0) engineUsed.push('SynapseInference Embeddings');
  } catch (err) {
    console.warn('[AI Matching] embed error:', (err as Error).message);
  }

  if (queryVector.length > 0) {
    try {
      const vsUsers = await base.vectorSearch<UserDoc>(COLLECTIONS.USERS, {
        vector: queryVector,
        field: 'mentorEmbedding',
        limit: 8,
        metric: 'cosine',
        as: 'data',
      });
      if (vsUsers?.items?.length) {
        engineUsed.push('SynapseBase Vector Search (Profiles)');
        for (const item of vsUsers.items) {
          const entry = scoreMap.get(item.id);
          if (entry) {
            entry.score += Math.max(0, item.similarity || 0) * 0.55;
            entry.signals.add(`Vector Profile (${Math.round((item.similarity || 0) * 100)}%)`);
          }
        }
      }
    } catch {
      // Fallback cosine similarity over stored mentorEmbedding
      for (const m of approvedMentors) {
        if (m.mentorEmbedding?.length) {
          const sim = cosineSimilarity(queryVector, m.mentorEmbedding);
          const entry = scoreMap.get(m.id)!;
          entry.score += Math.max(0, sim) * 0.55;
          entry.signals.add(`Semantic Cosine (${Math.round(sim * 100)}%)`);
        }
      }
    }

    try {
      const vsChunks = await base.vectorSearch<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS, {
        vector: queryVector,
        field: 'embedding',
        limit: 12,
        metric: 'cosine',
        as: 'data',
      });
      if (vsChunks?.items?.length) {
        engineUsed.push('SynapseBase Vector Search (CV/Notes)');
        for (const item of vsChunks.items) {
          const mentorId = (item.data || item.object)?.mentorId;
          if (mentorId && scoreMap.has(mentorId)) {
            const entry = scoreMap.get(mentorId)!;
            entry.score += Math.max(0, item.similarity || 0) * 0.35;
            entry.signals.add('CV/Notes Knowledge Match');
          }
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // 4. SynapseSearch Hybrid over Base collections
  try {
    const searchRes = (await client.search.hybrid(needText, {
      collections: [COLLECTIONS.USERS, COLLECTIONS.KNOWLEDGE_CHUNKS],
      limit: 10,
    })) as { items?: Array<{ id?: string; documentId?: string; score?: number; data?: Record<string, unknown> }> };

    if (Array.isArray(searchRes?.items) && searchRes.items.length > 0) {
      engineUsed.push('SynapseSearch Hybrid');
      for (const hit of searchRes.items) {
        const mentorId = String(hit.data?.mentorId || hit.documentId || hit.id || '');
        const entry = scoreMap.get(mentorId);
        if (entry) {
          entry.score += Math.min(0.4, (hit.score || 0.2) * 0.3);
          entry.signals.add('SynapseSearch Hybrid');
        }
      }
    }
  } catch {
    // Non-fatal
  }

  // 5. Lexical keyword boost (ensures exact tech terms like React, SQL, Unity, IELTS always score strongly)
  const lowerQuery = needText.toLowerCase();
  const queryTokens = lowerQuery
    .split(/[^a-zA-Z0-9À-ỹ+#]+/)
    .filter((t) => t.length >= 2);

  for (const m of approvedMentors) {
    const entry = scoreMap.get(m.id)!;
    const haystack = `${m.fullName} ${m.majorCode} ${m.majorName} ${m.headline} ${(m.skills || []).join(' ')} ${m.experience} ${m.bio} ${m.knowledgeSummary}`.toLowerCase();
    let hits = 0;
    for (const token of queryTokens) {
      if (haystack.includes(token)) hits++;
    }
    if (hits > 0) {
      entry.score += Math.min(0.65, hits * 0.14);
      entry.signals.add(`Khớp từ khóa (${hits})`);
    }
  }

  // Pick top 6 candidates for LLM reranking & explanation
  const rankedCandidates = [...approvedMentors]
    .sort((a, b) => (scoreMap.get(b.id)?.score || 0) - (scoreMap.get(a.id)?.score || 0))
    .slice(0, 6);

  const top3Fallback = rankedCandidates.slice(0, 3);

  // 6. Call SynapseInference Chat Completions for Top 3 ranking, personalized reasons & 3 sample questions
  let recommendations: MentorMatchRecommendation[] = [];
  try {
    const candidateBriefs = rankedCandidates.map((m) => ({
      id: m.id,
      name: m.fullName,
      studentId: m.studentId,
      cohort: m.cohort,
      major: `${m.majorCode} - ${m.majorName}`,
      headline: m.headline,
      skills: m.skills,
      experience: m.experience,
      knowledgeSummary: (m.knowledgeSummary || m.bio).slice(0, 360),
    }));

    const content = await callInferenceChat(
      [
        {
          role: 'system',
          content: `Bạn là hệ thống AI Matching của nền tảng Unimentor dành cho sinh viên.
Nhiệm vụ: Dựa trên nhu cầu học tập/định hướng của Mentee và danh sách ứng viên Mentor, hãy chọn ra ĐÚNG TOP ${Math.min(3, rankedCandidates.length)} Mentor phù hợp nhất.
BẮT BUỘC trả về JSON hợp lệ theo đúng cấu trúc (không giải thích ngoài JSON):
{
  "matches": [
    {
      "mentorId": "<id chính xác từ danh sách>",
      "matchScore": 95,
      "reason": "1-2 câu tiếng Việt cụ thể giải thích vì sao Mentor này khớp sát với nhu cầu của Mentee",
      "sampleQuestions": [
        "Câu hỏi mẫu 1 ngắn gọn, thực tế để hỏi AI Twin của Mentor này",
        "Câu hỏi mẫu 2",
        "Câu hỏi mẫu 3"
      ]
    }
  ]
}`,
        },
        {
          role: 'user',
          content: `Nhu cầu của sinh viên (Mentee):\n"${needText}"\n\nDanh sách Mentor ứng viên:\n${JSON.stringify(candidateBriefs, null, 2)}`,
        },
      ],
      { temperature: 0.35, max_tokens: 1800 }
    );
    const parsed = safeParseJson<{
      matches?: Array<{
        mentorId: string;
        matchScore: number;
        reason: string;
        sampleQuestions: string[];
      }>;
    }>(content);

    if (parsed?.matches?.length) {
      engineUsed.push('SynapseInference LLM Reranker');
      const byId = new Map(approvedMentors.map((m) => [m.id, m]));
      for (const item of parsed.matches.slice(0, 3)) {
        const mentor = byId.get(item.mentorId);
        if (!mentor) continue;
        recommendations.push({
          mentor: toPublicUser(mentor),
          matchScore: Math.max(70, Math.min(99, Math.round(Number(item.matchScore) || 88))),
          reason:
            item.reason ||
            `Mentor ${mentor.fullName} có thế mạnh về ${mentor.skills.slice(0, 3).join(', ')} phù hợp trực tiếp với mục tiêu của bạn.`,
          sampleQuestions:
            Array.isArray(item.sampleQuestions) && item.sampleQuestions.length >= 3
              ? item.sampleQuestions.slice(0, 3)
              : [
                  `Anh/chị có thể chia sẻ lộ trình học ${mentor.skills[0] || 'chuyên ngành'} từ cơ bản đến làm dự án không?`,
                  `Em đang gặp khó khăn về "${needText.slice(0, 60)}", anh/chị gợi ý hướng tiếp cận nào hiệu quả nhất?`,
                  `Để chuẩn bị portfolio/CV thực tập ngành ${mentor.majorCode}, em cần ưu tiên làm gì trước?`,
                ],
          retrievalSignals: Array.from(scoreMap.get(mentor.id)?.signals || ['AI Semantic Match']),
        });
      }
    }
  } catch (err) {
    console.warn('[AI Matching] LLM reranker fallback:', (err as Error).message);
  }

  // Deterministic fallback if LLM didn't return 3 items
  if (recommendations.length < Math.min(3, top3Fallback.length)) {
    const existingIds = new Set(recommendations.map((r) => r.mentor.id));
    for (let i = 0; i < top3Fallback.length && recommendations.length < 3; i++) {
      const m = top3Fallback[i];
      if (existingIds.has(m.id)) continue;
      recommendations.push({
        mentor: toPublicUser(m),
        matchScore: Math.max(78, 94 - i * 5),
        reason: `${m.fullName} (${m.cohort} ${m.majorCode}) chuyên sâu về ${m.skills.slice(0, 3).join(', ')} và đã hỗ trợ ${m.sessionsCompleted} buổi cố vấn 1–1.`,
        sampleQuestions: [
          `Anh/chị có thể chỉ em lộ trình nhanh nhất để nắm vững ${m.skills[0] || 'kỹ năng này'} không?`,
          `Khi mới bắt đầu học như em hiện tại, anh/chị thường tránh những lỗi sai nào?`,
          `Em nên làm mini-project nào về ${m.skills[1] || m.skills[0] || m.majorCode} để đưa vào CV?`,
        ],
        retrievalSignals: Array.from(scoreMap.get(m.id)?.signals || ['SynapseBase Retrieval']),
      });
    }
  }

  const result = { recommendations, engineUsed: Array.from(new Set(engineUsed)) };

  // Store in Synapse Faststore cache (120s TTL)
  try {
    await client.faststore.set(cacheKey, result, { ttlSeconds: 120 });
  } catch {
    // Non-fatal
  }

  return { ...result, cached: false };
}

/**
 * Feature B2: Mentor AI Twin 24/7 — RAG over Mentor's CV/Notes/FAQ in SynapseBase
 * + SynapseInference Chat + SynapseInference Decision escalation detection.
 */
export async function chatWithMentorTwin(params: {
  mentor: UserDoc;
  mentee: PublicUser;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{
  reply: string;
  citations: Array<{ sourceName: string; excerpt: string; similarity?: number }>;
  needsHumanMentor: boolean;
  escalationReason?: string;
  decisionConfidence?: number;
}> {
  const { mentor, mentee, message, history } = params;
  const client = getSynapseClient();
  const base = getBase();

  // 1. Retrieve relevant chunks from this Mentor's knowledge base via Vector Search
  let retrievedChunks: Array<{ sourceName: string; content: string; similarity: number }> = [];

  try {
    const [qVec] = await embedTexts([message]);
    if (qVec?.length) {
      try {
        const vs = await base.vectorSearch<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS, {
          vector: qVec,
          field: 'embedding',
          where: { mentorId: mentor.id },
          limit: 4,
          metric: 'cosine',
          as: 'data',
        });
        retrievedChunks = (vs.items || [])
          .map((item) => {
            const d = (item.data || item.object) as KnowledgeChunkDoc;
            return {
              sourceName: d?.sourceName || 'Ghi chú Mentor',
              content: d?.content || '',
              similarity: item.similarity || 0,
            };
          })
          .filter((c) => c.content);
      } catch {
        // Fallback: load mentor's chunks and rank locally by cosine similarity
        const allChunks = (await listAllDocs<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS))
          .map((w) => w.data)
          .filter((c) => c.mentorId === mentor.id);
        retrievedChunks = allChunks
          .map((c) => ({
            sourceName: c.sourceName || 'Ghi chú Mentor',
            content: c.content,
            similarity: c.embedding?.length ? cosineSimilarity(qVec, c.embedding) : 0.5,
          }))
          .sort((a, b) => b.similarity - a.similarity)
          .slice(0, 4);
      }
    }
  } catch (err) {
    console.warn('[AI Twin] retrieval warning:', (err as Error).message);
  }

  // Fallback if no chunks indexed yet
  if (retrievedChunks.length === 0) {
    const fallbackChunks = (await listAllDocs<KnowledgeChunkDoc>(COLLECTIONS.KNOWLEDGE_CHUNKS))
      .map((w) => w.data)
      .filter((c) => c.mentorId === mentor.id)
      .slice(0, 4);
    retrievedChunks = fallbackChunks.map((c) => ({
      sourceName: c.sourceName,
      content: c.content,
      similarity: 0.72,
    }));
  }

  // 2. Evaluate escalation using SynapseInference Decision-2.0 (should we suggest booking the real human Mentor?)
  let needsHumanMentor = false;
  let escalationReason: string | undefined;
  let decisionConfidence: number | undefined;

  const deepKeywords =
    /review\s*(code|cv|portfolio|đồ án|project)|mock\s*interview|phỏng vấn thử|định hướng\s*(lâu dài|nghề nghiệp)|bug\s*(phức tạp|khó|lạ)|sửa\s*bài|1[-–]1|gặp trực tiếp|call|lịch/i;

  try {
    const route = await client.inference.route(
      `Câu hỏi của sinh viên: ${message}. Số lượt hỏi trước đó: ${history.length}.`,
      {
        ai_twin_sufficient: 'Câu hỏi kiến thức cơ bản, FAQ, tài liệu hoặc mẹo học tập mà AI Twin có thể giải đáp đầy đủ ngay.',
        book_real_mentor:
          'Vấn đề chuyên sâu cần Mentor người thật kèm 1-1: review CV/code chi tiết, debug dự án thực tế, phỏng vấn thử, hoặc tư vấn định hướng cá nhân phức tạp.',
      },
      'Phân loại xem câu hỏi này có nên gợi ý đặt lịch gặp Mentor thật 1-1 hay không.'
    );
    decisionConfidence = route?.confidence;
    if (route?.best_choice === 'book_real_mentor' && (route.confidence ?? 0) >= 0.55) {
      needsHumanMentor = true;
      escalationReason = 'SynapseInference Decision nhận định chủ đề này cần trao đổi chuyên sâu 1–1 với Mentor thật.';
    }
  } catch {
    // Non-fatal; heuristic below handles escalation
  }

  if (!needsHumanMentor && (deepKeywords.test(message) || history.length >= 4)) {
    needsHumanMentor = true;
    escalationReason =
      history.length >= 4
        ? 'Bạn đã trao đổi khá sâu với AI Twin — đặt lịch 1–1 để Mentor hỗ trợ trực tiếp trên bài làm của bạn!'
        : 'Chủ đề này cần Mentor xem trực tiếp bài làm/CV hoặc demo thực tế trong buổi 1–1.';
  }

  // 3. Generate persona-grounded response using SynapseInference Chat
  const contextBlock =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map((c, idx) => `[Nguồn ${idx + 1} - ${c.sourceName}]:\n${c.content}`)
          .join('\n\n')
      : `Hồ sơ Mentor: ${mentor.headline}. Kỹ năng: ${mentor.skills.join(', ')}. Kinh nghiệm: ${mentor.experience}. ${mentor.bio}`;

  const systemPrompt = `Bạn là **Bản sao AI (Mentor AI Twin 24/7)** của anh/chị **${mentor.fullName}** (${mentor.studentId} · ${mentor.cohort} · ngành ${mentor.majorName}) trên nền tảng Unimentor.
Hồ sơ Mentor gốc:
- Chức danh: ${mentor.headline}
- Kỹ năng nổi bật: ${mentor.skills.join(', ')}
- Kinh nghiệm: ${mentor.experience}

TRI THỨC ĐỘC QUYỀN TỪ CV / GHI CHÚ / FAQ CỦA MENTOR:
${contextBlock}

NGUYÊN TẮC TRẢ LỜI:
1. Trả lời bằng tiếng Việt trang trọng, rõ ràng và dễ tiếp cận như cố vấn học thuật chia sẻ kinh nghiệm thực tiễn (xưng "tôi" hoặc "anh/chị", gọi sinh viên là "${mentee.fullName.split(' ').slice(-1)[0]}" hoặc "bạn").
2. Bám sát nguồn tri thức riêng của Mentor phía trên; trình bày rõ ràng, có gạch đầu dòng hoặc ví dụ ngắn dễ áp dụng.
3. KHÔNG bịa thông tin cá nhân ngoài hồ sơ. Nếu câu hỏi chuyên sâu cần thẩm định mã nguồn, đánh giá CV chi tiết hoặc xử lý sự cố phức tạp, hãy hướng dẫn bước đầu rồi đề xuất sinh viên chọn **"Đặt lịch gặp Mentor thật"** để trao đổi 1–1.
4. Giữ độ dài gọn gàng (khoảng 120–240 từ), đi thẳng vào trọng tâm.`;

  let reply = '';
  try {
    const messages = [
      { role: 'system' as const, content: systemPrompt },
      ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: message },
    ];
    reply = await callInferenceChat(messages, { temperature: 0.45, max_tokens: 1200 });
  } catch (err) {
    console.warn('[AI Twin] LLM chat fallback:', (err as Error).message);
  }

  if (!reply) {
    const excerpt = retrievedChunks[0]?.content || mentor.experience || mentor.bio;
    reply = `Xin chào! Tôi là Trợ lý AI Twin của Cố vấn **${mentor.fullName}** (${mentor.cohort} · ${mentor.majorCode}).\n\nDựa trên tài liệu chuyên môn về **${mentor.skills.slice(0, 3).join(', ')}**:\n> ${excerpt.slice(0, 320)}\n\nNếu bạn cần phân tích chuyên sâu trên mã nguồn hoặc bài làm thực tế, vui lòng chọn **"Đặt lịch gặp Mentor thật"** để đăng ký buổi cố vấn 1–1 trực tiếp.`;
    needsHumanMentor = true;
  }

  return {
    reply,
    citations: retrievedChunks.slice(0, 3).map((c) => ({
      sourceName: c.sourceName,
      excerpt: c.content.slice(0, 140) + (c.content.length > 140 ? '…' : ''),
      similarity: Math.round(Math.max(0, Math.min(1, c.similarity)) * 100),
    })),
    needsHumanMentor,
    escalationReason,
    decisionConfidence,
  };
}

/**
 * Feature D: Auto-Roadmap — Extracts an actionable Checklist with deadlines
 * from the 1-1 chat transcript when Mentor marks booking as COMPLETED.
 */
export async function generateAutoRoadmapFromSession(
  booking: BookingDoc,
  chatMessages: ChatMessageDoc[]
): Promise<{
  title: string;
  summary: string;
  items: RoadmapTaskItem[];
}> {
  const today = new Date();
  const formatOffsetDate = (days: number) => {
    const d = new Date(today.getTime() + days * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  };

  const transcript = chatMessages
    .filter((m) => m.senderRole !== 'SYSTEM')
    .slice(-40)
    .map((m) => `[${m.senderRole === 'MENTOR' ? `Mentor ${m.senderName}` : `Mentee ${m.senderName}`}]: ${m.content}`)
    .join('\n');

  try {
    const content = await callInferenceChat(
      [
        {
          role: 'system',
          content: `Bạn là AI thiết kế Lộ trình học tập (Auto-Roadmap) của Unimentor.
Nhiệm vụ: Đọc mục tiêu buổi cố vấn 1–1 và nội dung trao đổi giữa Cố vấn & Học viên, rồi trích xuất thành một **Checklist hành động thực tế có hạn chót** (4 đến 5 hạng mục rõ ràng, có thể đánh dấu hoàn thành).
Ngày hôm nay là ${formatOffsetDate(0)}.
BẮT BUỘC chỉ trả về JSON hợp lệ theo đúng schema:
{
  "title": "Tên lộ trình ngắn gọn (<= 65 ký tự)",
  "summary": "Tóm tắt 1-2 câu nội dung chính đã trao đổi và kết quả kỳ vọng",
  "items": [
    {
      "title": "Hành động cụ thể bắt đầu bằng động từ",
      "description": "Hướng dẫn ngắn cách thực hiện & tiêu chí hoàn thành",
      "dueDate": "YYYY-MM-DD (trong vòng 2-14 ngày tới)",
      "priority": "HIGH | MEDIUM | LOW",
      "resourceHint": "Tài liệu/từ khóa/công cụ gợi ý"
    }
  ]
}`,
        },
        {
          role: 'user',
          content: `Thông tin buổi học 1-1:
- Mentor: ${booking.mentorName} (${booking.mentorMajor})
- Mentee: ${booking.menteeName} (${booking.menteeMajor})
- Mục tiêu ban đầu: ${booking.goal}
- Nội dung chat trong buổi học:
${transcript || '(Buổi trao đổi trực tiếp tập trung vào mục tiêu: ' + booking.goal + ')'}`,
        },
      ],
      { temperature: 0.35, max_tokens: 1800 }
    );
    const parsed = safeParseJson<{
      title?: string;
      summary?: string;
      items?: Array<{
        title: string;
        description: string;
        dueDate: string;
        priority?: string;
        resourceHint?: string;
      }>;
    }>(content);

    if (parsed?.items?.length) {
      return {
        title: parsed.title || `Lộ trình: ${booking.goal.slice(0, 50)}`,
        summary:
          parsed.summary ||
          `Lộ trình hành động tự động tổng hợp từ buổi cố vấn 1–1 giữa Mentor ${booking.mentorName} và ${booking.menteeName}.`,
        items: parsed.items.slice(0, 6).map((item, idx) => ({
          id: newId('task'),
          title: item.title || `Nhiệm vụ ${idx + 1}`,
          description: item.description || 'Hoàn thành bài thực hành theo hướng dẫn của Mentor.',
          dueDate: /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate || '') ? item.dueDate : formatOffsetDate((idx + 1) * 3),
          priority: item.priority === 'HIGH' || item.priority === 'LOW' ? item.priority : 'MEDIUM',
          resourceHint: item.resourceHint || 'Xem lại ghi chú trong phòng chat 1–1',
          completed: false,
        })),
      };
    }
  } catch (err) {
    console.warn('[Auto-Roadmap] LLM extraction fallback:', (err as Error).message);
  }

  // Fallback roadmap grounded in booking goal & chat
  return {
    title: `Lộ trình hành động: ${booking.goal.slice(0, 48)}`,
    summary: `Checklist tự động tạo sau buổi cố vấn 1–1 cùng Mentor ${booking.mentorName}, giúp bạn chuyển hóa kiến thức trao đổi thành sản phẩm thực tế.`,
    items: [
      {
        id: newId('task'),
        title: 'Hệ thống lại ghi chú & kiến thức cốt lõi từ buổi học',
        description: `Tóm tắt 3 điểm quan trọng nhất đã thống nhất cùng Mentor ${booking.mentorName} về "${booking.goal}".`,
        dueDate: formatOffsetDate(2),
        priority: 'HIGH',
        resourceHint: 'Xem lại lịch sử Chat 1–1 trong mục Lịch hẹn',
        completed: false,
      },
      {
        id: newId('task'),
        title: 'Thực hành bài tập áp dụng đầu tiên (Mini Demo)',
        description: 'Tạo một nhánh code / bản thiết kế nhỏ áp dụng đúng phương pháp Mentor đã hướng dẫn.',
        dueDate: formatOffsetDate(5),
        priority: 'HIGH',
        resourceHint: 'GitHub / Figma / Tài liệu thực hành chuyên ngành',
        completed: false,
      },
      {
        id: newId('task'),
        title: 'Kiểm thử, tự review & ghi lại các câu hỏi còn vướng',
        description: 'Chạy thử các trường hợp biên, ghi chú bug hoặc điểm chưa chắc chắn để hỏi lại AI Twin của Mentor.',
        dueDate: formatOffsetDate(8),
        priority: 'MEDIUM',
        resourceHint: `Mentor AI Twin của ${booking.mentorName}`,
        completed: false,
      },
      {
        id: newId('task'),
        title: 'Hoàn thiện đầu ra & gửi báo cáo tiến độ cho Mentor',
        description: 'Tổng hợp kết quả hoàn thành vào portfolio hoặc đặt buổi follow-up ngắn nếu cần review sâu.',
        dueDate: formatOffsetDate(12),
        priority: 'LOW',
        resourceHint: 'Đặt lịch 1–1 trên Unimentor',
        completed: false,
      },
    ],
  };
}
