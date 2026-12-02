import { BaseDocument } from '@synapseone/sdk';
import { getBase, isSynapseStatus } from '../synapse/client';

export interface WrappedDoc<T> {
  id: string;
  data: T;
  version: number;
  createdAt: string;
  updatedAt: string;
}

function unwrapDoc<T>(doc: BaseDocument<T>): WrappedDoc<T> {
  const payload = (doc.data ?? doc.object ?? {}) as T;
  return {
    id: doc.id,
    data: payload,
    version: doc.version ?? 1,
    createdAt: doc.createdAt || new Date().toISOString(),
    updatedAt: doc.updatedAt || new Date().toISOString(),
  };
}

async function withRateLimitRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (isSynapseStatus(err, 429) && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 3500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw new Error('SynapseBase retry exhausted');
}

export async function getDocOrNull<T>(collection: string, id: string): Promise<WrappedDoc<T> | null> {
  try {
    const doc = await withRateLimitRetry(() => getBase().getDocument<T>(collection, id, { as: 'data' }));
    return unwrapDoc(doc);
  } catch (err) {
    if (isSynapseStatus(err, 404)) return null;
    throw err;
  }
}

export async function listAllDocs<T>(collection: string, maxItems = 500): Promise<Array<WrappedDoc<T>>> {
  const base = getBase();
  const out: Array<WrappedDoc<T>> = [];
  const pageSize = 100;
  let offset = 0;

  while (out.length < maxItems) {
    const batch = await withRateLimitRetry(() => base.listDocuments<T>(collection, { limit: pageSize, offset }));
    const items = Array.isArray(batch) ? batch : [];
    for (const doc of items) {
      out.push(unwrapDoc(doc));
    }
    if (items.length < pageSize) break;
    offset += pageSize;
  }

  return out;
}

export async function saveDoc<T extends Record<string, unknown>>(
  collection: string,
  id: string,
  data: T,
  ifVersion?: number
): Promise<WrappedDoc<T>> {
  const doc = await withRateLimitRetry(() =>
    getBase().setDocument<T>(collection, id, {
      data,
      ...(ifVersion !== undefined ? { ifVersion } : {}),
    })
  );
  return unwrapDoc(doc);
}

export async function removeDoc(collection: string, id: string): Promise<void> {
  try {
    await withRateLimitRetry(() => getBase().deleteDocument(collection, id));
  } catch (err) {
    if (isSynapseStatus(err, 404)) return;
    throw err;
  }
}

/**
 * Extracts readable UTF-8 text from uploaded CV/notes files (.txt, .md, .csv, .json, or simple .pdf text runs).
 */
export function extractTextFromUpload(buffer: Buffer, fileName: string, mimeType: string): string {
  const lower = fileName.toLowerCase();
  if (
    mimeType.startsWith('text/') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.json') ||
    lower.endsWith('.csv')
  ) {
    return buffer.toString('utf8').replace(/\0/g, '').trim();
  }

  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    // Best-effort lightweight text extraction from uncompressed PDF string literals
    const latin = buffer.toString('latin1');
    const runs: string[] = [];
    const regex = /\(([^()\\]{3,240})\)/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(latin)) !== null && runs.length < 400) {
      const cleaned = m[1].replace(/[^\x20-\x7E\u00C0-\u024F]/g, ' ').trim();
      if (cleaned.length >= 3) runs.push(cleaned);
    }
    const joined = runs.join(' ').replace(/\s+/g, ' ').trim();
    if (joined.length >= 30) return joined;
  }

  return '';
}

export function chunkText(text: string, chunkSize = 520, overlap = 80): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if ((current + '\n\n' + para).length <= chunkSize) {
      current = current ? `${current}\n\n${para}` : para;
    } else {
      if (current) chunks.push(current);
      if (para.length <= chunkSize) {
        current = para;
      } else {
        // Hard-slice long paragraphs with overlap
        let start = 0;
        while (start < para.length) {
          chunks.push(para.slice(start, start + chunkSize).trim());
          start += Math.max(100, chunkSize - overlap);
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
