import { withSession } from '@/session/browser-session';
import { isSessionEnded, SESSION_ENDED } from '@/session/constants';

const UNAUTHORIZED = 401;

// Calls this app's own API with the session bearer. A 401 means the session behind the bearer
// ended, so a new bearer is fetched through the dashboard and the request is sent once more.
export const sessionFetch = async (url: string, init?: RequestInit): Promise<Response> => {
  let refused: Response | undefined;
  const send = async (bearer: string | null) => {
    const headers = new Headers(init?.headers);
    if (bearer) headers.set('authorization', `Bearer ${bearer}`);
    const response = await fetch(url, { ...init, headers });
    if (response.status !== UNAUTHORIZED) return response;
    refused = response;
    return SESSION_ENDED;
  };

  // A renewal that failed leaves the refusal as the answer, the same as one that got no bearer.
  const result = await withSession(send).catch(() => SESSION_ENDED);
  return isSessionEnded(result) ? refused ?? new Response(null, { status: UNAUTHORIZED }) : result;
};
