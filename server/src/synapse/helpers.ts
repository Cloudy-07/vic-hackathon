import { FASTSTORE_PREFIX } from '../config/constants';
import { env } from '../config/env';
import { ChatAttachment, MentorFileRef, UserDoc } from '../types/models';
import { getSynapseClient } from './client';

export interface OnlineMentorPresence {
  userId: string;
  fullName?: string;
  skills?: string[];
  majorCode?: string;
  updatedAt?: string;
}

/**
 * Marks an approved Mentor as online in Synapse Faststore (TTL-backed presence).
 */
export async function setMentorPresence(mentor: UserDoc, ttlSeconds = 180): Promise<void> {
  await getSynapseClient().faststore.set(
    `${FASTSTORE_PREFIX.MENTOR_ONLINE}${mentor.id}`,
    {
      userId: mentor.id,
      fullName: mentor.fullName,
      skills: mentor.skills,
      majorCode: mentor.majorCode,
      updatedAt: new Date().toISOString(),
    },
    { ttlSeconds }
  );
}

/**
 * Removes a user's Mentor online presence key from Synapse Faststore.
 */
export async function clearMentorPresence(userId: string): Promise<void> {
  await getSynapseClient()
    .faststore.delete(`${FASTSTORE_PREFIX.MENTOR_ONLINE}${userId}`)
    .catch(() => {});
}

/**
 * Checks if a specific Mentor is currently online in Synapse Faststore.
 */
export async function isMentorOnline(userId: string): Promise<boolean> {
  return getSynapseClient()
    .faststore.exists(`${FASTSTORE_PREFIX.MENTOR_ONLINE}${userId}`)
    .catch(() => false);
}

/**
 * Lists all online Mentor IDs with a single Faststore prefix scan (avoids N+1 exists calls).
 */
export async function getOnlineMentorIds(limit = 100): Promise<Set<string>> {
  const onlineSet = new Set<string>();
  try {
    const scan = await getSynapseClient().faststore.listKeys({
      prefix: FASTSTORE_PREFIX.MENTOR_ONLINE,
      limit,
    });
    for (const item of scan?.keys || []) {
      const k = typeof item === 'string' ? item : String(item?.key || '');
      if (k.startsWith(FASTSTORE_PREFIX.MENTOR_ONLINE)) {
        onlineSet.add(k.slice(FASTSTORE_PREFIX.MENTOR_ONLINE.length));
      }
    }
  } catch {
    // Non-fatal if Faststore scan is temporarily unavailable
  }
  return onlineSet;
}

/**
 * Fetches online Mentor presence payloads from Synapse Faststore.
 */
export async function getOnlineMentors(limit = 100): Promise<OnlineMentorPresence[]> {
  const synapse = getSynapseClient();
  const out: OnlineMentorPresence[] = [];
  try {
    const scan = await synapse.faststore.listKeys({
      prefix: FASTSTORE_PREFIX.MENTOR_ONLINE,
      limit,
    });
    const keys = (scan?.keys || [])
      .map((item) => (typeof item === 'string' ? item : String(item?.key || '')))
      .filter(Boolean);

    const values = await Promise.all(
      keys.map(
        (k) =>
          synapse.faststore.get(k).catch(() => null) as Promise<{ value?: OnlineMentorPresence } | null>
      )
    );
    for (const val of values) {
      if (val?.value?.userId) out.push(val.value);
    }
  } catch {
    // Non-fatal
  }
  return out;
}

/**
 * Uploads a Multer file buffer to SynapseOCS and returns a normalized ChatAttachment reference.
 */
export async function uploadChatAttachmentToOcs(
  folder: string,
  file: Express.Multer.File
): Promise<ChatAttachment> {
  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  const key = `${folder}/${Date.now()}-${safeName}`;
  const contentType = file.mimetype || 'application/octet-stream';

  await getSynapseClient().ocs.putObject(env.synapse.ocsBucket, key, file.buffer, {
    contentType,
  });

  return {
    key,
    fileName: file.originalname,
    contentType,
    size: file.size,
    url: `/api/files/${encodeURIComponent(key)}`,
  };
}

/**
 * Uploads a Mentor CV / study document buffer to SynapseOCS and returns a MentorFileRef.
 */
export async function uploadMentorFileToOcs(
  userId: string,
  file: Express.Multer.File
): Promise<MentorFileRef> {
  const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  const key = `mentor-cv/${userId}/${Date.now()}-${safeName}`;
  const contentType = file.mimetype || 'application/octet-stream';

  await getSynapseClient().ocs.putObject(env.synapse.ocsBucket, key, file.buffer, {
    contentType,
  });

  return {
    key,
    fileName: file.originalname,
    contentType,
    size: file.size,
    uploadedAt: new Date().toISOString(),
  };
}
