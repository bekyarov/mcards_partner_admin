import { NextResponse } from 'next/server';
import { getMCardsClient, MCardsApiException } from '@/lib/mcards/client';

export async function GET() {
  try {
    const client = getMCardsClient();
    const response = await client.listCards();

    return NextResponse.json({
      success: true,
      data: response.results,
      pagination: response.pagination,
    });
  } catch (error) {
    console.error('mCards cards fetch error:', error);

    if (error instanceof MCardsApiException) {
      return NextResponse.json(error.toJSON(), { status: error.statusCode });
    }

    return NextResponse.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Failed to fetch cards',
        },
      },
      { status: 500 }
    );
  }
}
