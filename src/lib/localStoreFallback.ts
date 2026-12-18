import type { Neighborhood, Order, OrderStatus, Product, StoreSettings } from '@/src/types/store';

const STORE_KEY = 'croc_local_store_v1';
const ORDERS_KEY = 'croc_admin_orders_v1';

export interface LocalStorePatch {
  settings?: StoreSettings;
  products?: Product[];
  neighborhoods?: Neighborhood[];
}

export function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json');
}

export function readLocalStoreOverrides(): LocalStorePatch {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as LocalStorePatch;
  } catch {
    return {};
  }
}

export function writeLocalStoreOverrides(patch: LocalStorePatch): void {
  try {
    const current = readLocalStoreOverrides();
    const next: LocalStorePatch = {
      settings: patch.settings ?? current.settings,
      products: patch.products ?? current.products,
      neighborhoods: patch.neighborhoods ?? current.neighborhoods,
    };
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota issues
  }
}

export function readLocalAdminOrders(): Order[] {
  try {
    const raw = localStorage.getItem(ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Order[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function prependLocalAdminOrder(order: Order): void {
  try {
    const existing = readLocalAdminOrders().filter((o) => o.id !== order.id);
    const next = [order, ...existing].slice(0, 300);
    localStorage.setItem(ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota issues
  }
}

export function updateLocalAdminOrderStatus(orderId: string, status: OrderStatus): void {
  try {
    const existing = readLocalAdminOrders();
    const next = existing.map((o) =>
      o.id === orderId ? { ...o, status, updatedAt: Date.now() } : o
    );
    localStorage.setItem(ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota issues
  }
}
