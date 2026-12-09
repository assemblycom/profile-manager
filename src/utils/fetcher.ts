import { sessionFetch } from '@/utils/sessionFetch';

export const fetcher = (path: string | null) => {
  if (path) return sessionFetch(path).then((res) => res.json());
};
