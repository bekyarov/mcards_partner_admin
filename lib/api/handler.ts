import { NextRequest, NextResponse } from 'next/server';

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number
  ) {
    super(message);
  }
}

type RouteHandler = (
  request: NextRequest,
  context: { params: Promise<Record<string, string>> }
) => Promise<NextResponse>;

export function apiHandler(handler: RouteHandler): RouteHandler {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json(
          { error: { code: error.code, message: error.message } },
          { status: error.status }
        );
      }
      if (error instanceof Error) {
        if (error.message.includes('Forbidden')) {
          return NextResponse.json(
            { error: { code: 'FORBIDDEN', message: error.message } },
            { status: 403 }
          );
        }
        if (error.message === 'Unauthorized') {
          return NextResponse.json(
            { error: { code: 'UNAUTHORIZED', message: 'Please log in' } },
            { status: 401 }
          );
        }
      }
      console.error('API error:', error);
      return NextResponse.json(
        { error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' } },
        { status: 500 }
      );
    }
  };
}
