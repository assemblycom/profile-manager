'use client';

import { AssemblyBridge } from '@assembly-js/app-bridge';
import { useEffect, useState } from 'react';

// Tracks the session token the dashboard keeps refreshing, starting from the one in the page URL.
export const useSessionToken = (initialToken: string, portalUrl?: string): string => {
  const [token, setToken] = useState(initialToken);

  useEffect(() => {
    // A workspace on its own domain embeds the app from an origin the bridge does not know by default.
    if (portalUrl) AssemblyBridge.configure({ additionalOrigins: [portalUrl] });

    const current = AssemblyBridge.sessionToken.getCurrent()?.token;
    if (current) setToken(current);

    return AssemblyBridge.sessionToken.onTokenUpdate((data) => {
      setToken(data.token);
      // Server renders and reloads authenticate from the URL, so it has to carry the live token too.
      const url = new URL(window.location.href);
      url.searchParams.set('token', data.token);
      window.history.replaceState(window.history.state, '', url.toString());
    });
  }, [portalUrl]);

  return token;
};
