import { handleError } from '@/utils/common';
import { authenticate } from '@/utils/authenticate';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
  try {
    const session = await authenticate(request.nextUrl.searchParams.get('token'));
    const { data } = await session.copilot.getCustomFields();

    return NextResponse.json({ autofillFields: data });
  } catch (error) {
    return handleError(error);
  }
}
