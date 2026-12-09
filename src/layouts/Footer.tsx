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
    await sessionFetch('/api/custom-field-access', {
      method: 'PUT',
      body: JSON.stringify({ portalId, accesses }),
    });
    await sessionFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ portalId, profileLinks: appState?.mutableSettings }),
    });
    const settingsRes = await sessionFetch('/api/settings');
    const settings = await settingsRes.json();
    const customFieldAccessRes = await sessionFetch('/api/custom-field-access');
    const customFieldAccess = await customFieldAccessRes.json();
    appState?.setAppState((prev) => ({
      ...prev,
      settings: settings?.data?.profileLinks || [],
      mutableSettings: settings?.data?.profileLinks || [],
    }));
    appState?.setAppState((prev) => ({
      ...prev,
      customFieldAccess: customFieldAccess.data,
      mutableCustomFieldAccess: customFieldAccess.data,
    }));
    setLoading(false);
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
