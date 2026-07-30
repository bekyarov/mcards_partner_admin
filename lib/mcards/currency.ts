import { computeHmacSignature } from './hmac';
import type {
  BalanceUpdateRequest,
  BalanceIncrementRequest,
  ConversionRequest,
  ConversionResponse,
  CurrencyBalance,
  BalanceResponse,
  BalancesResponse,
} from './types';

interface CurrencyApiConfig {
  baseUrl: string;
  hmacKey: string;
  hmacSecret: string;
}

export function parseDollarAmount(dollars: number | string): number {
  return typeof dollars === 'string' ? parseFloat(dollars) : dollars;
}

class MCardsCurrencyClient {
  private config: CurrencyApiConfig;

  constructor(config: CurrencyApiConfig) {
    this.config = config;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    body?: unknown
  ): Promise<T> {
    const url = `${this.config.baseUrl}${path}`;
    const rawBody = body ? JSON.stringify(body) : '';
    const signature = computeHmacSignature(
      this.config.hmacSecret,
      method === 'GET' ? '' : rawBody
    );

    const response = await fetch(url, {
      method,
      headers: {
        'Authorization': `HMAC_256 ${this.config.hmacKey};${signature}`,
        'Content-Type': 'application/json',
      },
      body: body ? rawBody : undefined,
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Currency API error: ${response.status} - ${error}`);
    }

    return response.json();
  }

  async getBalances(cardholderCardUuid: string): Promise<BalancesResponse> {
    return this.request(
      'GET',
      `/api/currency/cardholder_cards/${cardholderCardUuid}/balances`
    );
  }

  async getBalance(
    cardholderCardUuid: string,
    currencyUuid: string
  ): Promise<CurrencyBalance> {
    return this.request(
      'GET',
      `/api/currency/cardholder_cards/${cardholderCardUuid}/balances/${currencyUuid}`
    );
  }

  async updateBalance(
    cardholderCardUuid: string,
    currencyUuid: string,
    data: BalanceUpdateRequest
  ): Promise<BalanceResponse> {
    return this.request(
      'PUT',
      `/api/currency/cardholder_cards/${cardholderCardUuid}/balances/${currencyUuid}/update`,
      data
    );
  }

  async incrementBalance(
    cardholderCardUuid: string,
    currencyUuid: string,
    data: BalanceIncrementRequest
  ): Promise<BalanceResponse> {
    return this.request(
      'POST',
      `/api/currency/cardholder_cards/${cardholderCardUuid}/balances/${currencyUuid}/increment`,
      data
    );
  }

  async convertCurrency(
    cardholderCardUuid: string,
    currencyUuid: string,
    data: ConversionRequest
  ): Promise<ConversionResponse> {
    return this.request(
      'POST',
      `/api/currency/cardholder_cards/${cardholderCardUuid}/balances/${currencyUuid}/convert`,
      data
    );
  }
}

// Singleton instance
let currencyClient: MCardsCurrencyClient | null = null;

export function getCurrencyClient(): MCardsCurrencyClient {
  if (!currencyClient) {
    const baseUrl =
      process.env.MCARDS_CURRENCY_API_URL || process.env.MCARDS_API_URL;
    const hmacKey =
      process.env.MCARDS_CURRENCY_HMAC_KEY || process.env.MCARDS_HMAC_KEY;
    const hmacSecret =
      process.env.MCARDS_CURRENCY_HMAC_SECRET || process.env.MCARDS_HMAC_SECRET;

    if (!baseUrl || !hmacKey || !hmacSecret) {
      throw new Error(
        'Missing shared or Currency-specific mCards API URL and HMAC credentials'
      );
    }

    currencyClient = new MCardsCurrencyClient({ baseUrl, hmacKey, hmacSecret });
  }

  return currencyClient;
}
