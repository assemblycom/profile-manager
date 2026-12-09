import { Stack } from '@mui/material';
import { Sidebar } from './views/Sidebar';
import MainSection from './views/MainSection';
import { SidebarDecider } from '@/hoc/SidebarDecider';
import { apiUrl } from '@/config';
import { ParsedClientProfileUpdatesResponse } from '@/types/clientProfileUpdates';
import { CustomFieldAccessResponse } from '@/types/customFieldAccess';
import { ContextUpdate } from '@/hoc/ContextUpdate';
import { CopilotAPI } from '@/utils/copilotApiUtils';
import { sessionRecoveryFor, startPageSession } from '@/session/page-session';
import { SessionBridge } from '@/session/SessionBridge';
import { SessionStarting } from '@/session/SessionStarting';
import InvalidToken from '@/components/atoms/InvalidToken';

export const revalidate = 0;

// The page calls this app's own API the way the browser does: with the session bearer in a header.
const withBearer = (bearer: string) => ({ authorization: `Bearer ${bearer}` });

async function getCustomFieldAccess(bearer: string): Promise<CustomFieldAccessResponse> {
  const res = await fetch(`${apiUrl}/api/custom-field-access`, {
    headers: withBearer(bearer),
    next: { tags: ['customFieldAccess'] },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`getCustomFieldAccess failed: ${res.status} ${body.slice(0, 200)}`);
  }

  const { data } = await res.json();

  return data;
}

async function getSettings(bearer: string) {
  const res = await fetch(`${apiUrl}/api/settings`, {
    headers: withBearer(bearer),
    next: { tags: ['settings'] },
  });

  if (!res.ok) {
    throw new Error('Something went wrong in getSettings');
  }

  const { data } = await res.json();

  return data;
}

type SearchParams = { [key: string]: string | string[] | undefined };

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const pageSession = await startPageSession(searchParams);
  if (!pageSession) {
    return <SessionStarting {...await sessionRecoveryFor(searchParams)} />;
  }
  const { session, identity } = pageSession;

  // This page is the internal-user view; a client's session must not render it.
  if (!identity.internalUserId) {
    return <InvalidToken />;
  }

  const copilotClient = new CopilotAPI(session.bearer);
  const [workspace, customFieldAccess, settings] = await Promise.all([
    copilotClient.getWorkspace(),
    getCustomFieldAccess(session.bearer),
    getSettings(session.bearer),
  ]);
  const { id: portalId } = workspace;

  return (
    <ContextUpdate
      settings={settings?.profileLinks || []}
      access={customFieldAccess}
      portalId={portalId}
      workspace={workspace}
    >
      <SessionBridge session={session} portalUrl={workspace.portalUrl} />
      <Stack direction="row">
        <MainSection />

        <SidebarDecider>
          <Sidebar />
        </SidebarDecider>
      </Stack>
    </ContextUpdate>
  );
}
