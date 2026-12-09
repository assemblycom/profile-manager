import { handleError, respondError } from '@/utils/common';
import { authenticate, bearerOf, requireAccessToClient } from '@/utils/authenticate';
import { NextResponse, NextRequest } from 'next/server';

export const maxDuration = 60;

// Every request is answered for the session in its authorization header, so none can be prerendered.
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const clientId = searchParams.get('clientId');
  if (!clientId) {
    return respondError('Missing client Id', 422);
  }
  try {
    const session = await authenticate(bearerOf(request));
    requireAccessToClient(session, clientId);
    const client = await session.copilot.getClient(clientId);

    return NextResponse.json({ data: client });
  } catch (error) {
    // Only the platform saying so means the client is missing; an outage keeps its own status.
    if ((error as { status?: number }).status === 404) return respondError('Client not found.', 404);
    return handleError(error);
  }
}
