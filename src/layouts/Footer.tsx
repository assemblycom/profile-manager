'use client';

import { FooterSave } from '@/components/footerSave/FooterSave';
import { useAppState } from '@/hooks/useAppState';
import { arraysHaveSameElements } from '@/utils/array';
import { useState } from 'react';
import { sessionFetch } from '@/utils/sessionFetch';

export const Footer = () => {
  const appState = useAppState();
  const [loading, setLoading] = useState(false);

  const handleCancel = () => {
    appState?.setAppState((prev) => ({ ...prev, mutableSettings: appState?.settings }));
    appState?.setAppState((prev) => ({ ...prev, mutableCustomFieldAccess: appState?.customFieldAccess }));
  };

  const handleSave = async () => {
    setLoading(true);
    let accesses = appState?.mutableCustomFieldAccess.map(({ id, permission }: any) => ({
      customFieldId: id,
      permissions: permission,
    }));
    const portalId = appState?.portalId;
    try {
      const saved = [
        await sessionFetch('/api/custom-field-access', {
          method: 'PUT',
          body: JSON.stringify({ portalId, accesses }),
        }),
        await sessionFetch('/api/settings', {
          method: 'PUT',
          body: JSON.stringify({ portalId, profileLinks: appState?.mutableSettings }),
        }),
      ];
      // The edits stay on screen with the save button when a save did not go through.
      if (saved.some((response) => !response.ok)) return;

      const settingsRes = await sessionFetch('/api/settings');
      const customFieldAccessRes = await sessionFetch('/api/custom-field-access');
      if (!settingsRes.ok || !customFieldAccessRes.ok) return;
      const settings = await settingsRes.json();
      const customFieldAccess = await customFieldAccessRes.json();
      appState?.setAppState((prev) => ({
        ...prev,
        settings: settings?.data?.profileLinks || [],
        mutableSettings: settings?.data?.profileLinks || [],
        customFieldAccess: customFieldAccess.data,
        mutableCustomFieldAccess: customFieldAccess.data,
      }));
    } catch (error: unknown) {
      console.error('Saving settings failed', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {arraysHaveSameElements(appState?.mutableSettings, appState?.settings) &&
      JSON.stringify(appState?.customFieldAccess) === JSON.stringify(appState?.mutableCustomFieldAccess) ? null : (
        <FooterSave type="1" loading={loading} handleSave={handleSave} handleCancel={handleCancel} />
      )}
    </>
  );
};
