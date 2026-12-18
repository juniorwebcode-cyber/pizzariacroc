import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_NEIGHBORHOODS,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
} from '@/src/data/seedData';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import { sanitizeId } from '@/src/lib/format';
import type {
  Neighborhood,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from '@/src/types/store';

function clampStr(val: string | undefined, max: number): string {
  if (!val) return '';
  return val.trim().slice(0, max);
}

export async function fetchStoreSettings(): Promise<{ settings: StoreSettings; existsInDb: boolean }> {
  const path = 'settings/store';
  try {
    const snap = await getDoc(doc(db, 'settings', 'store'));
    if (snap.exists()) {
      return {
        settings: { ...DEFAULT_STORE_SETTINGS, ...(snap.data() as Partial<StoreSettings>) },
        existsInDb: true,
      };
    }
    return { settings: DEFAULT_STORE_SETTINGS, existsInDb: false };
  } catch (error) {
    console.warn('Fallback to default store settings:', error);
    return { settings: DEFAULT_STORE_SETTINGS, existsInDb: false };
  }
}

export async function fetchPublicProducts(): Promise<{ products: Product[]; fromDb: boolean }> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('active', '==', true),
      limit(150)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Omit<Product, 'id'>), id: d.id }))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      return { products: items, fromDb: true };
    }
    return { products: DEFAULT_PRODUCTS, fromDb: false };
  } catch (error) {
    console.warn('Fallback to default catalog:', error);
    return { products: DEFAULT_PRODUCTS, fromDb: false };
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_PRODUCTS;
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<Product, 'id'>), id: d.id }))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicNeighborhoods(): Promise<{ neighborhoods: Neighborhood[]; fromDb: boolean }> {
  const path = 'neighborhoods';
  try {
    const q = query(
      collection(db, path),
      where('active', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const items = snap.docs
        .map((d) => ({ ...(d.data() as Omit<Neighborhood, 'id'>), id: d.id }))
        .sort((a, b) => a.name.localeCompare(b.name));
      return { neighborhoods: items, fromDb: true };
    }
    return { neighborhoods: DEFAULT_NEIGHBORHOODS, fromDb: false };
  } catch (error) {
    console.warn('Fallback to default neighborhoods:', error);
    return { neighborhoods: DEFAULT_NEIGHBORHOODS, fromDb: false };
  }
}

export async function fetchAllNeighborhoodsAdmin(): Promise<Neighborhood[]> {
  const path = 'neighborhoods';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    if (snap.empty) return DEFAULT_NEIGHBORHOODS;
    return snap.docs
      .map((d) => ({ ...(d.data() as Omit<Neighborhood, 'id'>), id: d.id }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  const path = 'settings/store';
  const payload = {
    name: clampStr(settings.name, 80) || 'PIZZAS CROC',
    shortName: clampStr(settings.shortName, 20) || 'CROC',
    address: clampStr(settings.address, 200),
    latitude: Number(settings.latitude) || -15.881846,
    longitude: Number(settings.longitude) || -47.802303,
    openTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(settings.openTime) ? settings.openTime : '18:00',
    closeTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(settings.closeTime) ? settings.closeTime : '23:30',
    storeStatusMode: settings.storeStatusMode,
    statusOpenText: clampStr(settings.statusOpenText, 40) || 'Loja Aberta',
    statusClosedText: clampStr(settings.statusClosedText, 40) || 'Loja Fechada',
    avgDeliveryMinutes: Math.min(240, Math.max(5, Number(settings.avgDeliveryMinutes) || 45)),
    avgPickupMinutes: Math.min(180, Math.max(5, Number(settings.avgPickupMinutes) || 25)),
    logoUrl: clampStr(settings.logoUrl, 500),
    bannerUrl: clampStr(settings.bannerUrl, 500),
    headerBgColor: /^#[0-9A-Fa-f]{6}$/.test(settings.headerBgColor) ? settings.headerBgColor : '#473E38',
    primaryColor: /^#[0-9A-Fa-f]{6}$/.test(settings.primaryColor) ? settings.primaryColor : '#FF6B00',
    accentColor: /^#[0-9A-Fa-f]{6}$/.test(settings.accentColor) ? settings.accentColor : '#DC2626',
    acceptedPaymentMethods: settings.acceptedPaymentMethods.length > 0 ? settings.acceptedPaymentMethods.slice(0, 6) : ['PIX'],
    autoConfirmationMessage: clampStr(settings.autoConfirmationMessage, 300),
    instagramUrl: clampStr(settings.instagramUrl, 300),
    instagramActive: Boolean(settings.instagramActive),
    facebookUrl: clampStr(settings.facebookUrl, 300),
    facebookActive: Boolean(settings.facebookActive),
    whatsappNumber: clampStr(settings.whatsappNumber, 30),
    whatsappActive: Boolean(settings.whatsappActive),
    tiktokUrl: clampStr(settings.tiktokUrl, 300),
    tiktokActive: Boolean(settings.tiktokActive),
    showFloatingWhatsApp: Boolean(settings.showFloatingWhatsApp),
    seoTitle: clampStr(settings.seoTitle, 100),
    seoDescription: clampStr(settings.seoDescription, 240),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'settings', 'store'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertProduct(product: Product, isNew: boolean): Promise<string> {
  const id = isNew ? `${sanitizeId(product.name)}_${Date.now().toString(36)}` : sanitizeId(product.id);
  const path = `products/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'products', id), {
        name: clampStr(product.name, 100),
        description: clampStr(product.description, 400),
        category: product.category,
        subcategory: clampStr(product.subcategory, 40),
        price: Math.max(0, Math.min(5000, Number(product.price) || 0)),
        imageUrl: clampStr(product.imageUrl, 500),
        active: Boolean(product.active),
        stockEnabled: Boolean(product.stockEnabled),
        stockQty: Math.max(0, Math.min(10000, Number(product.stockQty) || 0)),
        sortOrder: Math.max(0, Math.min(10000, Number(product.sortOrder) || 0)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', id), {
        name: clampStr(product.name, 100),
        description: clampStr(product.description, 400),
        category: product.category,
        subcategory: clampStr(product.subcategory, 40),
        price: Math.max(0, Math.min(5000, Number(product.price) || 0)),
        imageUrl: clampStr(product.imageUrl, 500),
        active: Boolean(product.active),
        stockEnabled: Boolean(product.stockEnabled),
        stockQty: Math.max(0, Math.min(10000, Number(product.stockQty) || 0)),
        sortOrder: Math.max(0, Math.min(10000, Number(product.sortOrder) || 0)),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeProduct(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertNeighborhood(nb: Neighborhood, isNew: boolean): Promise<string> {
  const id = isNew ? `nb_${sanitizeId(nb.name)}_${Date.now().toString(36)}` : sanitizeId(nb.id);
  const path = `neighborhoods/${id}`;
  try {
    const payload = {
      name: clampStr(nb.name, 100),
      fee: Math.max(0, Math.min(500, Number(nb.fee) || 0)),
      active: Boolean(nb.active),
      estimatedMinutes: Math.max(5, Math.min(240, Number(nb.estimatedMinutes) || 45)),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(doc(db, 'neighborhoods', id), payload);
    } else {
      await updateDoc(doc(db, 'neighborhoods', id), payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeNeighborhood(id: string): Promise<void> {
  const path = `neighborhoods/${id}`;
  try {
    await deleteDoc(doc(db, 'neighborhoods', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createOrderInFirestore(
  orderInput: Omit<Order, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Order> {
  const orderId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `orders/${orderId}`;
  const currentUid = auth.currentUser?.emailVerified ? auth.currentUser.uid : null;

  const docPayload = {
    orderNumber: clampStr(orderInput.orderNumber, 30),
    customerUid: currentUid,
    customerName: clampStr(orderInput.customerName, 100),
    customerPhone: clampStr(orderInput.customerPhone, 30),
    deliveryType: orderInput.deliveryType,
    neighborhoodId: clampStr(orderInput.neighborhoodId, 128),
    neighborhoodName: clampStr(orderInput.neighborhoodName, 100),
    addressStreet: clampStr(orderInput.addressStreet, 200),
    addressNumber: clampStr(orderInput.addressNumber, 30),
    addressComplement: clampStr(orderInput.addressComplement, 120),
    paymentMethod: orderInput.paymentMethod,
    changeFor: orderInput.changeFor ?? null,
    items: orderInput.items.slice(0, 30),
    subtotal: Math.max(0, Number(orderInput.subtotal) || 0),
    deliveryFee: Math.max(0, Number(orderInput.deliveryFee) || 0),
    total: Math.max(0, Number(orderInput.total) || 0),
    notes: clampStr(orderInput.notes, 400),
    status: orderInput.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), docPayload);
    return {
      ...orderInput,
      id: orderId,
      customerUid: currentUid,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as Omit<Order, 'id'>), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrderStatusAdmin(orderId: string, status: OrderStatus, notes?: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (notes !== undefined) {
      updatePayload.notes = clampStr(notes, 400);
    }
    await updateDoc(doc(db, 'orders', orderId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncDefaultCatalogToFirestore(): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'store'), {
      ...DEFAULT_STORE_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    DEFAULT_PRODUCTS.forEach((product) => {
      batch.set(doc(db, 'products', product.id), {
        name: product.name,
        description: product.description ?? '',
        category: product.category,
        subcategory: product.subcategory ?? '',
        price: product.price,
        imageUrl: product.imageUrl ?? '',
        active: product.active,
        stockEnabled: Boolean(product.stockEnabled),
        stockQty: product.stockQty ?? 0,
        sortOrder: product.sortOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    DEFAULT_NEIGHBORHOODS.forEach((nb) => {
      batch.set(doc(db, 'neighborhoods', nb.id), {
        name: nb.name,
        fee: nb.fee,
        active: nb.active,
        estimatedMinutes: nb.estimatedMinutes ?? 45,
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed');
  }
}

export async function checkIsAdminUser(
  uid: string,
  email: string | null,
  emailVerified: boolean
): Promise<{ isPanelAllowed: boolean; hasFirestoreAccess: boolean }> {
  if (!uid) return { isPanelAllowed: false, hasFirestoreAccess: false };
  const normalizedEmail = (email || '').trim().toLowerCase();

  if (normalizedEmail === 'jonasweb2rj@gmail.com' && emailVerified) {
    return { isPanelAllowed: true, hasFirestoreAccess: true };
  }

  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (snap.exists() && snap.data()?.role === 'admin') {
      return { isPanelAllowed: true, hasFirestoreAccess: true };
    }
  } catch {
    // Fall through to email-based panel check if admins doc is unreadable
  }

  if (normalizedEmail === 'admin@x.com') {
    return { isPanelAllowed: true, hasFirestoreAccess: false };
  }

  return { isPanelAllowed: false, hasFirestoreAccess: false };
}

export async function authorizeAdminUid(uid: string, email: string): Promise<void> {
  const cleanUid = uid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: email.trim().toLowerCase(),
      role: 'admin',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
