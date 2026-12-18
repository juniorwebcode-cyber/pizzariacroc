import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ShoppingBag } from 'lucide-react';
import { CartCheckoutDrawer } from '@/src/components/CartCheckoutDrawer';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { FloatingSocials } from '@/src/components/FloatingSocials';
import { Footer } from '@/src/components/Footer';
import { Header } from '@/src/components/Header';
import { HeroSection } from '@/src/components/HeroSection';
import { MenuSection } from '@/src/components/MenuSection';
import { PizzaCustomizerModal } from '@/src/components/PizzaCustomizerModal';
import { PWAPromptBanner } from '@/src/components/PWAPromptBanner';
import { ToastContainer } from '@/src/components/ToastContainer';
import { AdminGate } from '@/src/components/admin/AdminGate';
import { AdminPanel } from '@/src/components/admin/AdminPanel';
import {
  DEFAULT_NEIGHBORHOODS,
  DEFAULT_PRODUCTS,
  DEFAULT_STORE_SETTINGS,
} from '@/src/data/seedData';
import { auth, testConnection } from '@/src/lib/firebase';
import {
  checkIsAdminUser,
  fetchPublicNeighborhoods,
  fetchPublicProducts,
  fetchStoreSettings,
} from '@/src/lib/firestoreService';
import { isJsonResponse, readLocalStoreOverrides } from '@/src/lib/localStoreFallback';
import { formatBRL } from '@/src/lib/format';
import type {
  CartItem,
  Neighborhood,
  Product,
  StoreSettings,
  ToastMessage,
} from '@/src/types/store';

function getInitialRoute(): '/' | '/admin' {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
    return '/admin';
  }
  return '/';
}

export default function App() {
  const [route, setRoute] = useState<'/' | '/admin'>(getInitialRoute);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>(DEFAULT_NEIGHBORHOODS);
  const [dbInitialized, setDbInitialized] = useState(false);
  const [loadingMenu, setLoadingMenu] = useState(false);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isFirebasePanelAllowed, setIsFirebasePanelAllowed] = useState(false);
  const [isFirebaseFirestoreAdmin, setIsFirebaseFirestoreAdmin] = useState(false);

  // In-memory server-verified Bearer token (never persisted in localStorage/sessionStorage)
  const [serverAdminToken, setServerAdminToken] = useState<string | null>(null);
  const [serverAdminEmail, setServerAdminEmail] = useState<string | null>(null);

  // Cart state (persisted in localStorage)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('croc_cart_v1');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);

  // Pizza modal state
  const [pizzaModalOpen, setPizzaModalOpen] = useState(false);
  const [pizzaModalMode, setPizzaModalMode] = useState<'inteira' | 'meio_a_meio'>('inteira');
  const [preselectedFlavor, setPreselectedFlavor] = useState<Product | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (title: string, description?: string, variant: 'success' | 'error' | 'info' = 'success') => {
      const id = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      setToasts((prev) => [...prev, { id, title, description, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const navigate = useCallback((nextPath: '/' | '/admin') => {
    setRoute(nextPath);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(getInitialRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('croc_cart_v1', JSON.stringify(cart));
    } catch {
      // ignore quota errors
    }
  }, [cart]);

  useEffect(() => {
    if (settings.seoTitle) {
      document.title = settings.seoTitle;
    }
  }, [settings.seoTitle]);

  const loadStorefront = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const [settingsRes, productsRes, neighborhoodsRes, serverRes] = await Promise.all([
        fetchStoreSettings(),
        fetchPublicProducts(),
        fetchPublicNeighborhoods(),
        fetch('/api/storefront')
          .then((r) => (r.ok && isJsonResponse(r) ? r.json() : null))
          .catch(() => null),
      ]);

      const serverState = serverRes as {
        settings?: StoreSettings | null;
        products?: Product[] | null;
        neighborhoods?: Neighborhood[] | null;
      } | null;

      const localOverrides = readLocalStoreOverrides();

      setDbInitialized(settingsRes.existsInDb);
      setSettings(
        settingsRes.existsInDb
          ? settingsRes.settings
          : serverState?.settings || localOverrides.settings || settingsRes.settings
      );
      setProducts(
        productsRes.fromDb
          ? productsRes.products
          : serverState?.products || localOverrides.products || productsRes.products
      );
      setNeighborhoods(
        neighborhoodsRes.fromDb
          ? neighborhoodsRes.neighborhoods
          : serverState?.neighborhoods || localOverrides.neighborhoods || neighborhoodsRes.neighborhoods
      );
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  useEffect(() => {
    testConnection();
    loadStorefront();
  }, [loadStorefront]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const status = await checkIsAdminUser(
          currentUser.uid,
          currentUser.email,
          currentUser.emailVerified
        );
        setIsFirebasePanelAllowed(status.isPanelAllowed);
        setIsFirebaseFirestoreAdmin(status.hasFirestoreAccess);
      } else {
        setIsFirebasePanelAllowed(false);
        setIsFirebaseFirestoreAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isAnyAdmin = isFirebasePanelAllowed || Boolean(serverAdminToken);
  const activeAdminEmail = serverAdminEmail || user?.email || null;

  const crusts = useMemo(
    () => products.filter((p) => p.category === 'pizza_crust'),
    [products]
  );
  const flavors = useMemo(
    () => products.filter((p) => p.category === 'pizza_flavor'),
    [products]
  );
  const toppings = useMemo(
    () => products.filter((p) => p.category === 'pizza_topping'),
    [products]
  );
  const beverages = useMemo(
    () => products.filter((p) => p.category === 'beverage'),
    [products]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );

  const handleOpenPizzaModal = (
    mode: 'inteira' | 'meio_a_meio',
    flavor?: Product
  ) => {
    setPizzaModalMode(mode);
    setPreselectedFlavor(flavor || null);
    setPizzaModalOpen(true);
  };

  const handleAddPizzaToCart = (item: CartItem) => {
    setCart((prev) => [...prev, item]);
    notify('Adicionado à sacola!', item.title, 'success');
  };

  const handleAddBeverage = (bev: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.type === 'beverage' && i.productId === bev.id);
      if (existing) {
        return prev.map((i) =>
          i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          id: `bev_${bev.id}_${Date.now().toString(36)}`,
          type: 'beverage',
          productId: bev.id,
          title: bev.name,
          subtitle: bev.subcategory || 'Bebida Gelada',
          unitPrice: bev.price,
          quantity: 1,
          imageUrl: bev.imageUrl,
        },
      ];
    });
    notify('Bebida adicionada!', bev.name, 'success');
  };

  const handleUpdateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveCartItem = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <ErrorBoundary>
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {route === '/admin' ? (
        !isAnyAdmin ? (
          <AdminGate
            userEmail={user?.email ?? null}
            isAuthenticated={Boolean(user)}
            isAdmin={isFirebasePanelAllowed}
            authLoading={!authReady}
            onServerLogin={(token, email) => {
              setServerAdminToken(token);
              setServerAdminEmail(email);
            }}
            onBackHome={() => navigate('/')}
          />
        ) : (
          <AdminPanel
            userEmail={activeAdminEmail}
            firebaseUid={user?.uid ?? null}
            hasFirebaseAdmin={isFirebaseFirestoreAdmin}
            serverAdminToken={serverAdminToken}
            settings={settings}
            productsFallback={products}
            neighborhoodsFallback={neighborhoods}
            dbInitialized={dbInitialized}
            onSettingsUpdated={(next) => {
              setSettings(next);
            }}
            onCatalogSynced={loadStorefront}
            onServerLogout={() => {
              setServerAdminToken(null);
              setServerAdminEmail(null);
            }}
            onBackToStore={() => navigate('/')}
            onNotify={notify}
          />
        )
      ) : (
        <div className="min-h-screen bg-[#12100E] text-[#F5F2EE]">
          <PWAPromptBanner />

          <Header
            settings={settings}
            cartCount={cartCount}
            cartSubtotal={cartSubtotal}
            onOpenCart={() => setCartOpen(true)}
            onNavigate={navigate}
            currentPath={route}
          />

          <main>
            <HeroSection
              settings={settings}
              onStartPizza={() => handleOpenPizzaModal('inteira')}
            />

            <MenuSection
              settings={settings}
              flavors={flavors}
              beverages={beverages}
              loading={loadingMenu}
              onOpenPizzaModal={handleOpenPizzaModal}
              onAddBeverage={handleAddBeverage}
            />
          </main>

          <Footer
            settings={settings}
            isAdmin={isAnyAdmin}
            onNavigateAdmin={() => navigate('/admin')}
          />

          <FloatingSocials settings={settings} />

          {/* Sticky Mobile Cart Bar */}
          {cartCount > 0 && (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#322B26] bg-[#1A1715]/95 px-4 py-2.5 backdrop-blur-md md:hidden">
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="flex w-full items-center justify-between rounded-lg bg-[#FF6B00] px-4 py-2.5 text-sm font-bold text-white shadow-lg"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4" />
                  Ver Sacola ({cartCount})
                </span>
                <span className="font-mono tabular-nums">
                  {formatBRL(cartSubtotal)}
                </span>
              </button>
            </div>
          )}

          <PizzaCustomizerModal
            isOpen={pizzaModalOpen}
            initialMode={pizzaModalMode}
            preselectedFlavor={preselectedFlavor}
            crusts={crusts}
            flavors={flavors}
            toppings={toppings}
            onClose={() => setPizzaModalOpen(false)}
            onAddToCart={handleAddPizzaToCart}
          />

          <CartCheckoutDrawer
            isOpen={cartOpen}
            items={cart}
            neighborhoods={neighborhoods}
            settings={settings}
            onClose={() => setCartOpen(false)}
            onUpdateQty={handleUpdateCartQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => setCart([])}
            onNotify={notify}
          />
        </div>
      )}
    </ErrorBoundary>
  );
}
