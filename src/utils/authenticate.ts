import { Token, WorkspaceResponse } from '@/types/common';
import { CopilotAPI } from '@/utils/copilotApiUtils';

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403 = 401,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

const INVALID_TOKEN_MESSAGE = 'Invalid or expired token';

export interface Session {
  copilot: CopilotAPI;
  payload: Token;
  workspace: WorkspaceResponse;
  // The workspace the token was issued for; never taken from the request.
  portalId: string;
}

// The single place a request's token is trusted. The token carries no expiry of its own: only a
// platform call made with it tells us the five-minute session is still live, so every request makes one.
export const authenticate = async (token: string | null | undefined): Promise<Session> => {
  if (!token) throw new AuthError('Missing token');

  const copilot = new CopilotAPI(token);
  let payload: Token;
  try {
    payload = await copilot.getTokenPayload();
  } catch {
    throw new AuthError(INVALID_TOKEN_MESSAGE);
  }

  try {
    const workspace = await copilot.getWorkspace();
    return { copilot, payload, workspace, portalId: workspace.id };
  } catch (error: unknown) {
    // Only the platform refusing the session means it expired. An outage or a rate limit must not
    // be reported as a 401, or the browser would fetch a new token and replay for nothing.
    const status = (error as { status?: number }).status;
    if (status === 401 || status === 403) throw new AuthError(INVALID_TOKEN_MESSAGE);
    throw error;
  }
};

export const requireInternalUser = (session: Session): string => {
  const { internalUserId } = session.payload;
  if (!internalUserId) throw new AuthError('Only internal users can do this', 403);
  return internalUserId;
};

// Internal users may act on any client in their workspace; a client only on their own record.
export const requireAccessToClient = (session: Session, clientId: string): void => {
  const { internalUserId, clientId: ownClientId } = session.payload;
  if (internalUserId) return;
  if (!ownClientId || ownClientId !== clientId) throw new AuthError('Clients can only access their own profile', 403);
};
