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
  try {
    const payload = await copilot.getTokenPayload();
    const workspace = await copilot.getWorkspace();
    return { copilot, payload, workspace, portalId: workspace.id };
  } catch {
    throw new AuthError('Invalid or expired token');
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
