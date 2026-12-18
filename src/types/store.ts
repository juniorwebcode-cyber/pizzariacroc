export type ProductCategory =
  | 'pizza_flavor'
  | 'pizza_crust'
  | 'pizza_topping'
  | 'beverage';

export type OrderStatus =
  | 'pending'
  | 'preparing'
  | 'delivering'
  | 'completed'
  | 'cancelled';

export type PaymentMethod =
  | 'PIX'
  | 'Cartão de Crédito'
  | 'Cartão de Débito'
  | 'Dinheiro';

export type StoreStatusMode = 'auto' | 'open' | 'closed';

export interface StoreSettings {
  name: string;
  shortName: string;
  address: string;
  latitude: number;
  longitude: number;
  openTime: string;
  closeTime: string;
  storeStatusMode: StoreStatusMode;
  statusOpenText: string;
  statusClosedText: string;
  avgDeliveryMinutes: number;
  avgPickupMinutes: number;
  logoUrl: string;
  bannerUrl: string;
  headerBgColor: string;
  primaryColor: string;
  accentColor: string;
  acceptedPaymentMethods: PaymentMethod[];
  autoConfirmationMessage: string;
  instagramUrl: string;
  instagramActive: boolean;
  facebookUrl: string;
  facebookActive: boolean;
  whatsappNumber: string;
  whatsappActive: boolean;
  tiktokUrl: string;
  tiktokActive: boolean;
  showFloatingWhatsApp: boolean;
  seoTitle: string;
  seoDescription: string;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  category: ProductCategory;
  subcategory?: string;
  price: number;
  imageUrl?: string;
  active: boolean;
  stockEnabled?: boolean;
  stockQty?: number;
  sortOrder: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Neighborhood {
  id: string;
  name: string;
  fee: number;
  active: boolean;
  estimatedMinutes?: number;
  updatedAt?: unknown;
}

export interface CartPizzaSelection {
  mode: 'inteira' | 'meio_a_meio';
  crustId: string;
  crustName: string;
  crustPrice: number;
  flavors: {
    id: string;
    name: string;
    price: number;
  }[];
  toppings: {
    id: string;
    name: string;
    price: number;
  }[];
}

export interface CartItem {
  id: string;
  type: 'pizza' | 'beverage';
  title: string;
  subtitle: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
  imageUrl?: string;
  pizzaDetails?: CartPizzaSelection;
  productId?: string;
}

export interface OrderItemPayload {
  type: 'pizza' | 'beverage';
  title: string;
  subtitle: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  notes?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerUid?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryType: 'delivery' | 'pickup';
  neighborhoodId?: string;
  neighborhoodName?: string;
  addressStreet?: string;
  addressNumber?: string;
  addressComplement?: string;
  paymentMethod: PaymentMethod;
  changeFor?: number | null;
  items: OrderItemPayload[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  notes?: string;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'error' | 'info';
}
