// mCards Management API Client

import { getAccessToken, refreshToken } from './auth';
import {
  CardsResponse,
  LocationsResponse,
  CampaignsResponse,
  ActivitiesResponse,
  CardholdersResponse,
  CampaignsQueryParams,
  ActivitiesQueryParams,
  CardholdersQueryParams,
  MCardsApiError,
} from './types';

// ============================================
// Configuration
// ============================================

interface MCardsConfig {
  apiUrl: string;
  referer: string;
}

function getMCardsConfig(): MCardsConfig {
  const apiUrl = process.env.MCARDS_MANAGEMENT_API_URL;
  const referer = process.env.MCARDS_MANAGEMENT_REFERER;

  if (!apiUrl) {
    throw new Error('Missing MCARDS_MANAGEMENT_API_URL environment variable');
  }

  return {
    apiUrl,
    referer: referer || apiUrl,
  };
}

// ============================================
// HTTP Client
// ============================================

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: Record<string, unknown>;
  params?: Record<string, string | undefined>;
}

class MCardsManagementClient {
  private config: MCardsConfig;

  constructor() {
    this.config = getMCardsConfig();
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, params } = options;

    const url = new URL(`${this.config.apiUrl}${endpoint}`);
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          url.searchParams.append(key, value);
        }
      });
    }

    let accessToken = await getAccessToken();

    const makeRequest = async (token: string): Promise<Response> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Authorization-AccessJWT': token,
        referer: this.config.referer,
      };

      return fetch(url.toString(), {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
    };

    let response = await makeRequest(accessToken);

    // Handle 401 - token might be expired, try refresh
    if (response.status === 401) {
      accessToken = await refreshToken();
      response = await makeRequest(accessToken);
    }

    if (!response.ok) {
      const errorText = await response.text();
      let errorData: MCardsApiError;

      try {
        errorData = JSON.parse(errorText);
      } catch {
        errorData = {
          code: 'API_ERROR',
          message: `mCards API error: ${response.status} - ${errorText}`,
        };
      }

      throw new MCardsApiException(response.status, errorData);
    }

    return response.json();
  }

  // ============================================
  // API Methods
  // ============================================

  async listLocations(): Promise<LocationsResponse> {
    return this.request<LocationsResponse>('/api/management/locations');
  }

  async listCards(): Promise<CardsResponse> {
    return this.request<CardsResponse>('/api/management/cards');
  }

  async listCampaigns(params?: CampaignsQueryParams): Promise<CampaignsResponse> {
    return this.request<CampaignsResponse>('/api/management/campaigns', {
      params: params as Record<string, string | undefined>,
    });
  }

  async getCardholderActivities(
    cardholderUuid: string,
    params: ActivitiesQueryParams
  ): Promise<ActivitiesResponse> {
    return this.request<ActivitiesResponse>(
      `/api/management/cardholders/${cardholderUuid}/activities`,
      {
        params: {
          from_date: params.from_date,
          to_date: params.to_date,
        },
      }
    );
  }

  async searchCardholders(params?: CardholdersQueryParams): Promise<CardholdersResponse> {
    return this.request<CardholdersResponse>('/api/management/cardholders', {
      params: {
        search_text: params?.search_text,
        page: params?.page?.toString(),
        per_page: params?.per_page?.toString(),
      },
    });
  }
}

// ============================================
// Error Handling
// ============================================

export class MCardsApiException extends Error {
  public readonly statusCode: number;
  public readonly errorData: MCardsApiError;

  constructor(statusCode: number, errorData: MCardsApiError) {
    super(errorData.message);
    this.name = 'MCardsApiException';
    this.statusCode = statusCode;
    this.errorData = errorData;
  }

  toJSON() {
    return {
      error: {
        code: this.errorData.code,
        message: this.message,
        details: this.errorData.details,
      },
    };
  }
}

// ============================================
// Singleton Export
// ============================================

let clientInstance: MCardsManagementClient | null = null;

export function getMCardsClient(): MCardsManagementClient {
  if (!clientInstance) {
    clientInstance = new MCardsManagementClient();
  }
  return clientInstance;
}

export function createMCardsClient(): MCardsManagementClient {
  return new MCardsManagementClient();
}
