import { sessionFetch } from '@/utils/sessionFetch';

// SWR key: the path plus the token the page started with. The live token is added when the request is
// made, so a refreshed token never changes the key.
export type SessionKey = { path: string; token: string };

export const fetcher = (key: SessionKey | null) => {
  if (key) {
    return sessionFetch(key.token, (token) => {
      const separator = key.path.includes('?') ? '&' : '?';
      return { url: `${key.path}${separator}token=${token}` };
    }).then((res) => res.json());
  }
};
