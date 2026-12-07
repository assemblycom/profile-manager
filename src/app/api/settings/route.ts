import { NextRequest, NextResponse } from 'next/server';
import { SettingRequestSchema } from '@/types/settings';
import { SettingService } from '@/app/api/settings/services/setting.service';
import { handleError } from '@/utils/common';
import { authenticate, requireInternalUser } from '@/utils/authenticate';

export const maxDuration = 60;

export async function PUT(request: NextRequest) {
  const requestData = await request.json();
  const setting = SettingRequestSchema.safeParse(requestData);
  if (!setting.success) {
    return NextResponse.json(setting.error.issues, { status: 422 });
  }
  try {
    const session = await authenticate(setting.data.token);
    requireInternalUser(session);
    await new SettingService().save({ ...setting.data, portalId: session.portalId });

    return NextResponse.json({});
  } catch (error) {
    return handleError(error);
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await authenticate(request.nextUrl.searchParams.get('token'));
    const setting = await new SettingService().findByPortalId(session.portalId);

    return NextResponse.json({ data: setting?.data });
  } catch (error) {
    return handleError(error);
  }
}
