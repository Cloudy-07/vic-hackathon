import { BaseService, SynapseOneClient, SynapseOneError } from '@synapseone/sdk';
import { env, hasSynapseCredentials } from '../config/env';

let singletonClient: SynapseOneClient | null = null;
let authInitialized = false;
let lastAuthError: string | null = null;
let verifiedPrincipal: Record<string, unknown> | null = null;

export function getSynapseClient(): SynapseOneClient {
  if (!singletonClient) {
    singletonClient = new SynapseOneClient({
      baseUrl: env.synapse.baseUrl,
      apiKey: env.synapse.apiKey || undefined,
      token: env.synapse.token || undefined,
      tenant: env.synapse.tenant,
      timeoutMs: 25_000,
      maxAttempts: 3,
    });
  }
  return singletonClient;
}

/**
 * Returns the BaseService bound to SYNAPSEONE_BASE_DATABASE if configured,
 * otherwise the tenant's default SynapseBase namespace.
 */
export function getBase(): BaseService {
  const client = getSynapseClient();
  return env.synapse.baseDatabase ? client.base.database(env.synapse.baseDatabase) : client.base;
}

export async function ensureSynapseAuth(): Promise<{
  connected: boolean;
  principal?: Record<string, unknown> | null;
  error?: string;
}> {
  const client = getSynapseClient();

  if (!hasSynapseCredentials()) {
    lastAuthError =
      'Chưa cấu hình thông tin xác thực SynapseOne trong tệp .env (SYNAPSEONE_API_KEY hoặc SYNAPSEONE_EMAIL + SYNAPSEONE_PASSWORD + SYNAPSEONE_ORG_SLUG).';
    return { connected: false, error: lastAuthError };
  }

  if (authInitialized && verifiedPrincipal) {
    return { connected: true, principal: verifiedPrincipal };
  }

  try {
    // If no API key / token, perform IAM login using email + password + orgSlug
    if (!env.synapse.apiKey && !env.synapse.token && env.synapse.email) {
      if (env.synapse.password) {
        const res = await client.iam.loginWithPassword({
          email: env.synapse.email,
          password: env.synapse.password,
          orgSlug: env.synapse.orgSlug || undefined,
        });
        client.setToken(res.accessToken);
      } else {
        const res = await client.iam.login(env.synapse.email, env.synapse.orgSlug || 'acme');
        client.setToken(res.accessToken);
      }
    }

    const verified = (await client.iam.verify()) as Record<string, unknown>;
    verifiedPrincipal = verified;
    authInitialized = true;
    lastAuthError = null;
    return { connected: true, principal: verified };
  } catch (err) {
    const message = formatSynapseError(err);
    lastAuthError = message;
    authInitialized = false;
    return { connected: false, error: message };
  }
}

export function getSynapseAuthStatus() {
  return {
    configured: hasSynapseCredentials(),
    authenticated: authInitialized,
    baseUrl: env.synapse.baseUrl,
    authMode: env.synapse.apiKey
      ? 'X-API-Key'
      : env.synapse.token
        ? 'Bearer Token'
        : env.synapse.email
          ? 'IAM Login'
          : 'Not Configured',
    principal: verifiedPrincipal,
    lastError: lastAuthError,
  };
}

export function formatSynapseError(err: unknown): string {
  if (err instanceof SynapseOneError) {
    const body = err.body as Record<string, unknown> | undefined;
    const detail = body?.message || body?.error || err.message;
    return `[SynapseOne ${err.status ?? 'NET'}] ${String(detail)}`;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

export function isSynapseStatus(err: unknown, status: number): boolean {
  return err instanceof SynapseOneError && err.status === status;
}
