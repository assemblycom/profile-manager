import { SessionIdentity, verifySessionBearer } from '@/session/platform-session';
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

const BEARER_PREFIX = 'Bearer ';

export interface Session {
  copilot: CopilotAPI;
  // Who the bearer belongs to, as the platform reported it.
  payload: SessionIdentity;
  // The workspace the session was issued for; never taken from the request.
  portalId: string;
}

export const bearerOf = (request: Request): string | null => {
  const header = request.headers.get('authorization');
  return header?.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length) : null;
};

// The single place a request's bearer is trusted. This app cannot check a bearer's signature, so
// the platform is asked who it belongs to. An outage there is thrown as it is and never reported
// as a 401, or the browser would fetch a new bearer and replay for nothing.
export const authenticate = async (bearer: string | null | undefined): Promise<Session> => {
  if (!bearer) throw new AuthError('Missing session');

  const payload = await verifySessionBearer(bearer);
  if (!payload) throw new AuthError('Invalid or expired session');

  return { copilot: new CopilotAPI(bearer), payload, portalId: payload.workspaceId };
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
