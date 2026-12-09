import { handleError } from '@/utils/common';
import { authenticate, bearerOf } from '@/utils/authenticate';
import { NextRequest, NextResponse } from 'next/server';

// Every request is answered for the session in its authorization header, so none can be prerendered.
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const session = await authenticate(bearerOf(request));
    const { data } = await session.copilot.getCustomFields();

    return NextResponse.json({ autofillFields: data });
  } catch (error) {
    return handleError(error);
  }
}
