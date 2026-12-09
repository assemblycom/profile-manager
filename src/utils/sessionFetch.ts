import { withSession } from '@/session/browser-session';
import { isSessionEnded, SESSION_ENDED } from '@/session/constants';

const UNAUTHORIZED = 401;

// Calls this app's own API with the session bearer. A 401 means the session behind the bearer
// ended, so a new bearer is fetched through the dashboard and the request is sent once more.
// The 401 is returned when no new bearer could be had.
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

  // Rejects when the request or the renewal failed to go through, so a caller never mistakes a
  // save that did not happen for one that did.
  const result = await withSession(send);
  return isSessionEnded(result) ? refused ?? new Response(null, { status: UNAUTHORIZED }) : result;
};
