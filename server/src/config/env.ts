import path from 'node:path';
import dotenv from 'dotenv';

// Load root .env first (d:\VIC hackathon\.env), then server/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 4200),
  jwtSecret: process.env.JWT_SECRET || 'unimentor_hackathon_jwt_secret_2026',
  clientUrl: (process.env.CLIENT_URL || 'http://localhost:5175').replace(/\/$/, ''),
  roadmapReminderDelaySeconds: Math.max(5, Number(process.env.ROADMAP_REMINDER_DELAY_SECONDS || 45)),

  synapse: {
    baseUrl: (process.env.SYNAPSEONE_BASE_URL || 'https://api.synapseone.space').replace(/\/$/, ''),
    apiKey: (process.env.SYNAPSEONE_API_KEY || '').trim(),
    token: (process.env.SYNAPSEONE_TOKEN || '').trim(),
    email: (process.env.SYNAPSEONE_EMAIL || '').trim(),
    password: (process.env.SYNAPSEONE_PASSWORD || '').trim(),
    orgSlug: (process.env.SYNAPSEONE_ORG_SLUG || '').trim(),
    tenant: (process.env.SYNAPSEONE_TENANT || '').trim() || undefined,
    baseDatabase: (process.env.SYNAPSEONE_BASE_DATABASE || '').trim() || undefined,
    ocsBucket: (process.env.SYNAPSEONE_OCS_BUCKET || 'unimentor-files').trim().toLowerCase(),
    llmModel: (process.env.SYNAPSEONE_LLM_MODEL || '').trim() || undefined,
  },
};

export function hasSynapseCredentials(): boolean {
  return Boolean(
    env.synapse.apiKey ||
    env.synapse.token ||
    (env.synapse.email && env.synapse.orgSlug)
  );
}
