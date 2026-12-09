import { NextResponse } from 'next/server';
import { matchesCopilotApiError } from '@/exceptions/copilot';
import { AuthError } from '@/utils/authenticate';
import { SessionUnavailableError } from '@/session/platform-session';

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
  // The session could not be checked, which says nothing about it; the browser keeps its bearer.
  if (error instanceof SessionUnavailableError) {
    return respondError('Please try again.', 503);
  }
  if (matchesCopilotApiError(error)) {
    apiError = {
      message: error.body.message,
      status: error.status,
    };
  }
  return respondError(apiError.message, apiError.status);
}
