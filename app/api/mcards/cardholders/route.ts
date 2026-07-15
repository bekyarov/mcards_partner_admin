import { NextRequest, NextResponse } from 'next/server';
import { getMCardsClient, MCardsApiException } from '@/lib/mcards/client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search_text = searchParams.get('search_text') || undefined;
    const page = searchParams.get('page');
    const per_page = searchParams.get('per_page');

    const client = getMCardsClient();
    const response = await client.searchCardholders({
      search_text,
      page: page ? parseInt(page, 10) : undefined,
      per_page: per_page ? parseInt(per_page, 10) : undefined,
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error('mCards cardholders search error:', error);

    if (error instanceof MCardsApiException) {
      return NextResponse.json(error.toJSON(), { status: error.statusCode });
    }

    return NextResponse.json(
      { error: { code: 'INTERNAL_ERROR', message: 'Failed to search cardholders' } },
      { status: 500 }
    );
  }
}
