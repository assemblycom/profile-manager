import { AssemblyBridge } from '@assembly-js/app-bridge';

// The dashboard replaces the session token every few minutes, so the token is read at call time;
// the one a component captured when it rendered may already have expired.
export const getSessionToken = (fallback: string): string => AssemblyBridge.sessionToken.getCurrent()?.token || fallback;

type RequestBuilder = (token: string) => { url: string; init?: RequestInit };

// Calls this app's own API with the live token. A 401 means the session expired between the
// dashboard's refreshes, so it asks for a new token and tries once more.
export const sessionFetch = async (fallbackToken: string, build: RequestBuilder): Promise<Response> => {
  const send = (token: string) => {
    const { url, init } = build(token);
    return fetch(url, init);
  };

  const response = await send(getSessionToken(fallbackToken));
  if (response.status !== 401) return response;

  try {
    const fresh = await AssemblyBridge.sessionToken.refresh();
    return await send(fresh.token);
  } catch {
    return response;
  }
};
