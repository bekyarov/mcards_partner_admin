// mCards Management API Types

// ============================================
// Auth0 Types
// ============================================

export interface Auth0TokenRequest {
  grant_type: 'password';
  username: string;
  password: string;
  audience: string;
  client_id: string;
  client_secret: string;
}

export interface Auth0TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

// ============================================
// Common Types
// ============================================

export interface Pagination {
  page: number;
  per_page: number;
  count: number;
  total_count: number;
}

export interface PaginatedResponse<T> {
  results: T[];
  pagination: Pagination;
}

// ============================================
// Cardholder Types
// ============================================

export interface Cardholder {
  uuid: string;
  given_name: string;
  family_name: string;
  full_name: string;
  phone: string;
  email: string;
  status: 'active' | 'removed' | 'pending';
  picture: string;
  created_at: string;
  updated_at: string;
}

export type CardholdersResponse = PaginatedResponse<Cardholder>;

// ============================================
// Card Types
// ============================================

export interface Card {
  uuid: string;
  last4: string | null;
  currency: string;
  status: 'active' | 'inactive' | 'pending';
  disabled: boolean;
  expiry_date: string | null;
  created_at: string;
  updated_at: string;
  cardholder: Cardholder;
  total_spent: number;
  total_transactions: number;
}

export type CardsResponse = PaginatedResponse<Card>;

// ============================================
// Location Types
// ============================================

export interface Location {
  uuid: string;
  name: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  latitude?: number;
  longitude?: number;
  created_at: string;
  updated_at: string;
}

export type LocationsResponse = PaginatedResponse<Location>;

// ============================================
// Campaign Types
// ============================================

export interface Campaign {
  uuid: string;
  name: string;
  description?: string;
  status: string;
  start_date?: string;
  end_date?: string;
  created_at: string;
  updated_at: string;
  items?: CampaignItem[];
}

export interface CampaignItem {
  uuid: string;
  name: string;
  description?: string;
}

export type CampaignsResponse = PaginatedResponse<Campaign>;

// ============================================
// Activity Types
// ============================================

export interface Activity {
  uuid: string;
  type: string;
  description?: string;
  amount?: number;
  currency?: string;
  merchant_name?: string;
  created_at: string;
}

export type ActivitiesResponse = PaginatedResponse<Activity>;

// ============================================
// API Error Types
// ============================================

export interface MCardsApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

// ============================================
// Query Parameters
// ============================================

export interface CampaignsQueryParams {
  from_date?: string;
  include?: 'items';
}

export interface ActivitiesQueryParams {
  from_date: string;
  to_date: string;
}

export interface CardholdersQueryParams {
  search_text?: string;
  page?: number;
  per_page?: number;
}

// ============================================
// Currency Types
// ============================================

export interface CurrencyBalance {
  currency_uuid: string;
  available_balance: number;
  current_balance?: number;
  held_balance?: number;
}

export interface BalanceUpdateRequest {
  update_to_available_balance: number;
  update_to_current_balance: number;
}

export interface BalanceIncrementRequest {
  card_transaction_uuid: string;
  increment_to_available_balance: number;
  increment_to_current_balance: number;
}

export interface ConversionRequest {
  converted_amount: number;
  update_to_available_balance: number;
  update_to_current_balance: number;
  increment_to_available_balance: number;
  increment_to_current_balance: number;
}

export interface ConversionResponse {
  cardholder_card_uuid: string;
  converted_amount: number;
  balance: CurrencyBalance;
}

export interface BalanceResponse {
  cardholder_card_uuid: string;
  balance: CurrencyBalance;
}

export interface BalancesResponse {
  balances: CurrencyBalance[];
  pagination: { count: number; page: number; per_page: number; total_count: number };
}
