import type { AuthSession, InsuranceCategory, Product } from '../types';

export type { Product } from '../types';
const BUSINESS_API = '/api/business';
const PRODUCT_API = '/api/v1/products';

export class BusinessApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'BusinessApiError';
  }
}

async function responseError(response: Response): Promise<BusinessApiError> {
  const payload = await response.json().catch(() => null);
  let detail = payload?.detail ?? payload?.message;
  if (Array.isArray(detail)) detail = detail.map((item: { msg?: string }) => item.msg || '请检查填写内容').join('；');
  return new BusinessApiError(typeof detail === 'string' ? detail : response.status === 401 ? '登录已过期，请重新登录' : '服务暂时不可用，请稍后重试', response.status);
}

const accountReads = new Set<() => void>();
function invalidateAccountReads() {
  accountReads.forEach(invalidate => invalidate());
}

async function request<T>(path: string, init?: RequestInit, base = BUSINESS_API): Promise<T> {
  const mutating = !['GET', 'HEAD'].includes(init?.method?.toUpperCase() ?? 'GET');
  if (mutating) invalidateAccountReads();
  try {
    return await fetchJson<T>(path, init, base);
  } finally {
    if (mutating) invalidateAccountReads();
  }
}

async function fetchJson<T>(path: string, init?: RequestInit, base = BUSINESS_API): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...init?.headers } });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new BusinessApiError('无法连接服务，请检查网络后重试', 0);
  }
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('business-session-expired'));
    throw await responseError(response);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

const json = (body: unknown) => JSON.stringify(body);

// Share only unfinished reads. Settled results/errors are never cached, so a
// later refresh still reaches the server. One component cannot abort a read
// that another subscriber (including a StrictMode remount) is using.
function pendingRead<T>(load: () => Promise<T>) {
  let pending: Promise<T> | null = null;
  return {
    read(): Promise<T> {
      if (pending) return pending;
      const current = load();
      pending = current;
      const release = () => { if (pending === current) pending = null; };
      void current.then(release, release);
      return current;
    },
    invalidate() { pending = null; },
  };
}

function accountRead<T>(load: () => Promise<T>) {
  const read = pendingRead(load);
  accountReads.add(read.invalidate);
  return read.read;
}

const productListRead = pendingRead(() => request<Product[]>('', undefined, PRODUCT_API).then(products => products.map(normalizeProduct)));
export const listBusinessProducts = productListRead.read;
export function getProduct(id: number): Promise<Product> {
  return request<Product>(`/${id}`, undefined, PRODUCT_API).then(normalizeProduct);
}
function normalizeProduct(product: Product): Product {
  return { ...product, description: product.description || '', min_premium: Number(product.min_premium), max_premium: product.max_premium === null ? null : Number(product.max_premium), highlights: product.highlights || [] };
}

const sessionRead = pendingRead(() => request<AuthSession>('/auth/me'));
export const getMe = sessionRead.read;
async function changeSession<T>(path: string, body?: unknown): Promise<T> {
  sessionRead.invalidate();
  try {
    return await request<T>(path, { method: 'POST', body: body === undefined ? undefined : json(body) });
  } finally {
    // Reads started before/during an account change must not be reused after it.
    sessionRead.invalidate();
  }
}
export const login = (values: { username: string; password: string }) => changeSession<AuthSession>('/auth/login', values);
export const register = (values: { username: string; password: string; displayName: string; email: string }) => changeSession<AuthSession>('/auth/register', values);
export const logout = () => changeSession<void>('/auth/logout');
export const listFavorites = accountRead(() => request<number[]>('/favorites'));
export const addFavorite = (id: number) => request<void>(`/favorites/${id}`, { method: 'PUT' });
export const removeFavorite = (id: number) => request<void>(`/favorites/${id}`, { method: 'DELETE' });

export type Relationship = 'self' | 'spouse' | 'child' | 'parent' | 'other';
export interface MemberInput {
  name: string;
  relation: Relationship;
  birth_date: string;
  gender: 'male' | 'female';
}
export interface Member extends MemberInput { id: number; created_at: string }
export const listMembers = accountRead(() => request<Member[]>('/members'));
export const createMember = (values: MemberInput) => request<Member>('/members', { method: 'POST', body: json(values) });
export const updateMember = (id: number, values: MemberInput) => request<Member>(`/members/${id}`, { method: 'PATCH', body: json(values) });
export const deleteMember = (id: number) => request<void>(`/members/${id}`, { method: 'DELETE' });

export interface QuoteInput {
  product_id: number;
  member_id: number;
  coverage_amount: 100000 | 300000 | 500000 | 1000000;
  has_social_security: boolean;
}
export interface Quote {
  id: string;
  product_id: number;
  member_id: number;
  insured_name: string;
  premium_amount: number;
  coverage_amount: number;
  has_social_security: boolean;
  expires_at: string;
  pricing_mode: 'demo_formula';
  is_demo: true;
}
export interface OrderInput {
  quote_id: string;
  holder_name: string;
  holder_phone: string;
  disclosure_accepted: boolean;
  health_confirmed: boolean;
  plan_item_id?: string;
}
export interface Order {
  id: string;
  order_number: string;
  product_id: number;
  product_name: string;
  category: InsuranceCategory;
  insurer: string;
  member_id: number;
  insured_name: string;
  holder_name: string;
  holder_phone: string;
  premium_amount: number;
  coverage_amount: number;
  status: 'pending_payment' | 'paid' | 'cancelled';
  created_at: string;
  is_demo: true;
  policy_id: string | null;
  plan_item_id?: string | null;
}
export interface Policy {
  id: string;
  policy_number: string;
  order_id: string;
  product_id: number;
  product_name: string;
  category: InsuranceCategory;
  insurer: string;
  member_id: number;
  insured_name: string;
  holder_name: string;
  premium_amount: number;
  coverage_amount: number;
  status: 'active' | 'expired';
  effective_at: string;
  expires_at: string;
  renewal_reminder: boolean;
  is_demo: true;
  created_at: string;
}
export const createQuote = (values: QuoteInput) => request<Quote>('/quotes', { method: 'POST', body: json(values) });
export const createOrder = (values: OrderInput) => request<Order>('/orders', { method: 'POST', body: json(values) });
export const listOrders = accountRead(() => request<Order[]>('/orders'));
export const payOrder = (id: string) => request<{ order: Order; policy: Policy }>(`/orders/${encodeURIComponent(id)}/pay`, { method: 'POST' });
export const cancelOrder = (id: string) => request<Order>(`/orders/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
export const listPolicies = accountRead(() => request<Policy[]>('/policies'));
export const updatePolicy = (id: string, values: { renewal_reminder: boolean }) => request<Policy>(`/policies/${encodeURIComponent(id)}`, { method: 'PATCH', body: json(values) });

export async function downloadPolicy(id: string): Promise<void> {
  const response = await fetch(`${BUSINESS_API}/policies/${encodeURIComponent(id)}/document`, { credentials: 'include' });
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('business-session-expired'));
    throw await responseError(response);
  }
  const href = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = href;
  link.download = `安心保-模拟保单-${id}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export interface ClaimInput {
  policy_id: string;
  claim_type: InsuranceCategory;
  amount: number;
  incident_date: string;
  description: string;
  contact_phone: string;
}
export interface Claim extends ClaimInput {
  id: string;
  claim_number: string;
  product_name: string;
  insured_name: string;
  status: 'submitted';
  submitted_at: string;
  updated_at: string;
  timeline: Array<{ title: string; description: string; at: string }>;
  required_materials: string[];
  is_demo: true;
}
export const listClaims = accountRead(() => request<Claim[]>('/claims'));
export const getClaim = (id: string) => request<Claim>(`/claims/${encodeURIComponent(id)}`);
export const createClaim = (values: ClaimInput, idempotencyKey?: string) => request<Claim>('/claims', {
  method: 'POST',
  body: json(values),
  headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
});
