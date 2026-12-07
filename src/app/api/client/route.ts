import { handleError, respondError } from '@/utils/common';
import { authenticate, requireAccessToClient } from '@/utils/authenticate';
import { NextResponse, NextRequest } from 'next/server';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const clientId = searchParams.get('clientId');
  if (!clientId) {
    return respondError('Missing client Id', 422);
  }
  try {
    const session = await authenticate(searchParams.get('token'));
    requireAccessToClient(session, clientId);
    const client = await session.copilot.getClient(clientId);

    return NextResponse.json({ data: client });
  } catch (error) {
    // Only the platform saying so means the client is missing; an outage keeps its own status.
    if ((error as { status?: number }).status === 404) return respondError('Client not found.', 404);
    return handleError(error);
  }
}
