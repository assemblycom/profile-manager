import { NextRequest, NextResponse } from 'next/server';
import { CustomFieldAccessRequestSchema } from '@/types/customFieldAccess';
import { CustomFieldAccessService } from '@/app/api/custom-field-access/services/customFieldAccess.service';
import { handleError } from '@/utils/common';
import { authenticate, requireInternalUser } from '@/utils/authenticate';

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const session = await authenticate(request.nextUrl.searchParams.get('token'));
    const customFields = (await session.copilot.getCustomFields()).data;

    const customFieldAccessService = new CustomFieldAccessService();
    const customFieldAccesses = await customFieldAccessService.findAll(session.portalId);

    const customFieldsWithAccess = customFields?.map((customField) => {
      const customFieldAccess = customFieldAccesses.find((access) => access.customFieldId === customField.id);
      return {
        ...customField,
        permission: customFieldAccess ? customFieldAccess.permissions : [],
      };
    });

    return NextResponse.json({ data: customFieldsWithAccess });
  } catch (error) {
    return handleError(error);
  }
}

export async function PUT(request: NextRequest) {
  const data = await request.json();
  const customFieldAccess = CustomFieldAccessRequestSchema.safeParse(data);
  if (!customFieldAccess.success) {
    return NextResponse.json(customFieldAccess.error.issues, { status: 422 });
  }
  try {
    const session = await authenticate(customFieldAccess.data.token);
    requireInternalUser(session);
    const customFieldAccessService = new CustomFieldAccessService();
    await customFieldAccessService.save({ ...customFieldAccess.data, portalId: session.portalId });

    return NextResponse.json({});
  } catch (error) {
    return handleError(error);
  }
}
