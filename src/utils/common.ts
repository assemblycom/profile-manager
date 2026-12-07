import { NextResponse } from 'next/server';
import { matchesCopilotApiError } from '@/exceptions/copilot';
import { AuthError } from '@/utils/authenticate';

export function respondError(message: string, status: number = 500) {
  return NextResponse.json(
    { message },
    {
      status,
    },
  );
}

export function handleError(error: unknown) {
  console.error(error);
  let apiError = {
    message: 'Something went wrong',
    status: 500,
  };
  if (error instanceof AuthError) {
    return respondError(error.message, error.status);
  }
  if (matchesCopilotApiError(error)) {
    apiError = {
      message: error.body.message,
      status: error.status,
    };
  }
  return respondError(apiError.message, apiError.status);
}
