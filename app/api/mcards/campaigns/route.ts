import { NextRequest, NextResponse } from 'next/server';
import { getMCardsClient, MCardsApiException } from '@/lib/mcards/client';
import { CampaignsQueryParams } from '@/lib/mcards/types';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const params: CampaignsQueryParams = {};

    const fromDate = searchParams.get('from_date');
    if (fromDate) {
      params.from_date = fromDate;
    }

    const include = searchParams.get('include');
    if (include === 'items') {
      params.include = 'items';
    }

    const client = getMCardsClient();
    const response = await client.listCampaigns(params);

    return NextResponse.json({
      success: true,
      data: response.results,
      pagination: response.pagination,
    });
  } catch (error) {
    console.error('mCards campaigns fetch error:', error);

    if (error instanceof MCardsApiException) {
      return NextResponse.json(error.toJSON(), { status: error.statusCode });
    }

    return NextResponse.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: error instanceof Error ? error.message : 'Failed to fetch campaigns',
        },
      },
      { status: 500 }
    );
  }
}
