import React, { useCallback, useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  ArrowLeft,
  BarChart3,
  Database,
  LogOut,
  MapPin,
  Package,
  Settings,
  Store,
} from 'lucide-react';
import {
  DEFAULT_NEIGHBORHOODS,
  DEFAULT_PRODUCTS,
} from '@/src/data/seedData';
import { auth } from '@/src/lib/firebase';
import {
  authorizeAdminUid,
  fetchAllNeighborhoodsAdmin,
  fetchAllProductsAdmin,
  fetchOrdersAdmin,
  syncDefaultCatalogToFirestore,
} from '@/src/lib/firestoreService';
import {
  isJsonResponse,
  readLocalAdminOrders,
  readLocalStoreOverrides,
  writeLocalStoreOverrides,
} from '@/src/lib/localStoreFallback';
import type {
  Neighborhood,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from '@/src/types/store';
import { AdminDashboard } from './AdminDashboard';
import { AdminPOS } from './AdminPOS';
import { AdminProducts } from './AdminProducts';
import { AdminSettings } from './AdminSettings';

interface AdminPanelProps {
  userEmail: string | null;
  firebaseUid: string | null;
  hasFirebaseAdmin: boolean;
  serverAdminToken: string | null;
  settings: StoreSettings;
  productsFallback: Product[];
  neighborhoodsFallback: Neighborhood[];
  dbInitialized: boolean;
  onSettingsUpdated: (next: StoreSettings) => void;
  onCatalogSynced: () => Promise<void>;
  onServerLogout: () => void;
  onBackToStore: () => void;
  onNotify: (title: string, description?: string, variant?: 'success' | 'error' | 'info') => void;
}

type AdminTab = 'pdv' | 'dashboard' | 'products' | 'delivery' | 'site';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  userEmail,
  firebaseUid,
  hasFirebaseAdmin,
  serverAdminToken,
  settings,
  productsFallback,
  neighborhoodsFallback,
  dbInitialized,
  onSettingsUpdated,
  onCatalogSynced,
  onServerLogout,
  onBackToStore,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('pdv');
  const [orders, setOrders] = useState<Order[]>([]);
  const [adminProducts, setAdminProducts] = useState<Product[]>(
    productsFallback.length > 0 ? productsFallback : DEFAULT_PRODUCTS
  );
  const [adminNeighborhoods, setAdminNeighborhoods] = useState<Neighborhood[]>(
    neighborhoodsFallback.length > 0 ? neighborhoodsFallback : DEFAULT_NEIGHBORHOODS
  );
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [syncingDb, setSyncingDb] = useState(false);
  const [delegateUid, setDelegateUid] = useState('');
  const [authorizingUid, setAuthorizingUid] = useState(false);

  const getAuthToken = useCallback(async (): Promise<string | null> => {
    if (serverAdminToken) return serverAdminToken;
    if (auth.currentUser) {
      return await auth.currentUser.getIdToken();
    }
    return null;
  }, [serverAdminToken]);

  const persistServerStorefront = useCallback(
    async (patch: {
      settings?: StoreSettings;
      products?: Product[];
      neighborhoods?: Neighborhood[];
    }) => {
      writeLocalStoreOverrides(patch);
      const token = await getAuthToken();
      if (!token) return;
      await fetch('/api/admin/storefront', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      }).catch(() => {});
    },
    [getAuthToken]
  );

  const loadAdminData = useCallback(async () => {
    setLoadingOrders(true);
    try {
      if (hasFirebaseAdmin) {
        const [ord, prods, nbs] = await Promise.all([
          fetchOrdersAdmin(),
          fetchAllProductsAdmin(),
          fetchAllNeighborhoodsAdmin(),
        ]);
        setOrders(ord);
        setAdminProducts(prods);
        setAdminNeighborhoods(nbs);
      } else {
        const token = await getAuthToken();
        const [ordersRes, sfRes] = await Promise.all([
          fetch('/api/admin/orders', {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          }).catch(() => null),
          fetch('/api/storefront').catch(() => null),
        ]);

        const localOrders = readLocalAdminOrders();
        if (ordersRes && ordersRes.ok && isJsonResponse(ordersRes)) {
          const ordData = (await ordersRes.json()) as { orders?: Order[] };
          const serverOrders = ordData.orders || [];
          setOrders(serverOrders.length > 0 ? serverOrders : localOrders);
        } else {
          setOrders(localOrders);
        }

        const localOverrides = readLocalStoreOverrides();
        if (sfRes && sfRes.ok && isJsonResponse(sfRes)) {
          const sfData = (await sfRes.json()) as {
            products?: Product[] | null;
            neighborhoods?: Neighborhood[] | null;
          };
          if (sfData.products && sfData.products.length > 0) {
            setAdminProducts(sfData.products);
          } else if (localOverrides.products && localOverrides.products.length > 0) {
            setAdminProducts(localOverrides.products);
          }
          if (sfData.neighborhoods && sfData.neighborhoods.length > 0) {
            setAdminNeighborhoods(sfData.neighborhoods);
          } else if (
            localOverrides.neighborhoods &&
            localOverrides.neighborhoods.length > 0
          ) {
            setAdminNeighborhoods(localOverrides.neighborhoods);
          }
        } else {
          if (localOverrides.products && localOverrides.products.length > 0) {
            setAdminProducts(localOverrides.products);
          }
          if (
            localOverrides.neighborhoods &&
            localOverrides.neighborhoods.length > 0
          ) {
            setAdminNeighborhoods(localOverrides.neighborhoods);
          }
        }
      }
    } catch (err) {
      console.error(err);
      onNotify('Erro ao carregar dados do painel', undefined, 'error');
    } finally {
      setLoadingOrders(false);
    }
  }, [getAuthToken, hasFirebaseAdmin, onNotify]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleSyncCatalog = async () => {
    if (!hasFirebaseAdmin) {
      onNotify(
        'Catálogo pronto no servidor',
        'Para sincronizar também com a nuvem do Firebase, conecte sua conta Google no login.',
        'info'
      );
      return;
    }
    setSyncingDb(true);
    try {
      await syncDefaultCatalogToFirestore();
      await Promise.all([onCatalogSynced(), loadAdminData()]);
      onNotify(
        'Banco de dados configurado!',
        'Todos os 40 sabores, bordas, adicionais, bebidas e bairros foram gravados no Firestore.',
        'success'
      );
    } catch {
      onNotify('Erro ao sincronizar catálogo', undefined, 'error');
    } finally {
      setSyncingDb(false);
    }
  };

  const handleSignOut = async () => {
    onServerLogout();
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'pdv', label: 'PDV Balcão', icon: <Store className="h-4 w-4" /> },
    { id: 'dashboard', label: 'Dashboard & Pedidos', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'products', label: 'Produtos', icon: <Package className="h-4 w-4" /> },
    { id: 'delivery', label: 'Delivery & Bairros', icon: <MapPin className="h-4 w-4" /> },
    { id: 'site', label: 'Site & Redes', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#12100E] text-[#F5F2EE]">
      {/* Top Admin Bar */}
      <header className="sticky top-0 z-30 border-b border-[#2E2824] bg-[#1A1715]/95 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToStore}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#342D28] bg-[#241F1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2F2824]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Ver Loja
            </button>
            <h1 className="font-display text-base font-bold text-white sm:text-lg">
              {settings.name} · Admin & PDV
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[#A89F97] sm:inline">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#342D28] px-3 py-1.5 text-xs font-semibold text-[#C8BEB6] hover:border-[#DC2626] hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Initial Firestore Sync Prompt when Google Firebase Admin is active and Firestore is empty */}
        {hasFirebaseAdmin && !dbInitialized && (
          <div className="mb-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#FF6B00]/50 bg-[#FF6B00]/10 p-4 sm:flex-row sm:items-center print:hidden">
            <div>
              <p className="font-display text-sm font-bold text-white">
                Publicar catálogo completo no Firebase Firestore
              </p>
              <p className="mt-0.5 text-xs text-[#E5DDD5]">
                Seu novo banco de dados Firebase está pronto! Clique ao lado para gravar automaticamente os 40 sabores, bordas, 25 adicionais, bebidas, bairros de Sobradinho e configurações.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingDb}
              onClick={handleSyncCatalog}
              className="inline-flex items-center gap-2 rounded-lg bg-[#FF6B00] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#e86100] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Database className="h-4 w-4" />
              {syncingDb ? 'Configurando...' : 'Configurar Banco Agora'}
            </button>
          </div>
        )}

        {/* Informational Banner for Vercel Static Operator (admin@x.com before UID cloud linking) */}
        {!hasFirebaseAdmin && firebaseUid && (
          <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-xl border border-[#2E2824] bg-[#1A1715] p-3.5 text-xs text-[#C8BEB6] sm:flex-row sm:items-center print:hidden">
            <div>
              <p className="font-semibold text-white">
                Modo Operador PDV ativo ({userEmail})
              </p>
              <p className="mt-0.5 text-[#A89F97]">
                Para sincronizar pedidos e alterações na nuvem Firebase entre vários dispositivos, peça ao proprietário para autorizar seu UID na aba Site & Redes:{' '}
                <code className="rounded bg-[#12100E] px-1.5 py-0.5 font-mono text-[11px] text-[#FF6B00]">
                  {firebaseUid}
                </code>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(firebaseUid).catch(() => {});
                onNotify('UID copiado!', firebaseUid, 'info');
              }}
              className="rounded-lg border border-[#342D28] bg-[#241F1C] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#FF6B00] whitespace-nowrap shrink-0"
            >
              Copiar UID
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2420] pb-4 print:hidden">
          <div className="flex flex-wrap gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  activeTab === item.id
                    ? 'bg-[#FF6B00] text-white'
                    : 'border border-[#2E2824] bg-[#1A1715] text-[#C8BEB6] hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </div>

          {hasFirebaseAdmin && dbInitialized && (
            <button
              type="button"
              disabled={syncingDb}
              onClick={handleSyncCatalog}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2824] bg-[#1A1715] px-3 py-2 text-xs font-medium text-[#A89F97] hover:border-[#FF6B00] hover:text-white"
            >
              <Database className="h-3.5 w-3.5" />
              {syncingDb ? 'Sincronizando...' : 'Restaurar Catálogo Padrão'}
            </button>
          )}
        </div>

        {/* Active Workspace */}
        {activeTab === 'pdv' && (
          <AdminPOS
            products={adminProducts}
            neighborhoods={adminNeighborhoods}
            settings={settings}
            hasFirebaseAdmin={hasFirebaseAdmin}
            onOrderCreated={(order) => setOrders((prev) => [order, ...prev])}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'dashboard' && (
          <AdminDashboard
            orders={orders}
            loading={loadingOrders}
            hasFirebaseAdmin={hasFirebaseAdmin}
            getAuthToken={getAuthToken}
            onRefresh={loadAdminData}
            onStatusUpdated={(orderId, status: OrderStatus) =>
              setOrders((prev) =>
                prev.map((o) => (o.id === orderId ? { ...o, status } : o))
              )
            }
            onNotify={onNotify}
          />
        )}

        {activeTab === 'products' && (
          <AdminProducts
            products={adminProducts}
            hasFirebaseAdmin={hasFirebaseAdmin}
            getAuthToken={getAuthToken}
            onSaveLocalFallback={async (nextProducts) => {
              setAdminProducts(nextProducts);
              await persistServerStorefront({ products: nextProducts });
              await onCatalogSynced();
            }}
            onChanged={async () => {
              await Promise.all([loadAdminData(), onCatalogSynced()]);
            }}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'delivery' && (
          <AdminSettings
            mode="delivery"
            settings={settings}
            neighborhoods={adminNeighborhoods}
            hasFirebaseAdmin={hasFirebaseAdmin}
            getAuthToken={getAuthToken}
            onSaveSettingsFallback={async (nextSettings) => {
              await persistServerStorefront({ settings: nextSettings });
            }}
            onSaveNeighborhoodsFallback={async (nextNeighborhoods) => {
              setAdminNeighborhoods(nextNeighborhoods);
              await persistServerStorefront({ neighborhoods: nextNeighborhoods });
              await onCatalogSynced();
            }}
            onSettingsSaved={onSettingsUpdated}
            onNeighborhoodsChanged={async () => {
              await Promise.all([loadAdminData(), onCatalogSynced()]);
            }}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'site' && (
          <div className="space-y-6">
            <AdminSettings
              mode="site"
              settings={settings}
              neighborhoods={adminNeighborhoods}
              hasFirebaseAdmin={hasFirebaseAdmin}
              getAuthToken={getAuthToken}
              onSaveSettingsFallback={async (nextSettings) => {
                await persistServerStorefront({ settings: nextSettings });
              }}
              onSaveNeighborhoodsFallback={async (nextNeighborhoods) => {
                setAdminNeighborhoods(nextNeighborhoods);
                await persistServerStorefront({ neighborhoods: nextNeighborhoods });
                await onCatalogSynced();
              }}
              onSettingsSaved={onSettingsUpdated}
              onNeighborhoodsChanged={async () => {
                await Promise.all([loadAdminData(), onCatalogSynced()]);
              }}
              onNotify={onNotify}
            />

            {hasFirebaseAdmin && userEmail?.toLowerCase() === 'jonasweb2rj@gmail.com' && (
              <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5 space-y-3">
                <h3 className="font-display text-base font-bold text-white">
                  Autorizar Operador na Nuvem Firebase (admin@x.com)
                </h3>
                <p className="text-xs text-[#A89F97]">
                  Cole o UID exibido ao entrar com admin@x.com para liberar escrita compartilhada no Firestore em qualquer navegador.
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!delegateUid.trim()) return;
                    setAuthorizingUid(true);
                    try {
                      await authorizeAdminUid(delegateUid.trim(), 'admin@x.com');
                      setDelegateUid('');
                      onNotify('Operador autorizado na nuvem!', 'admin@x.com agora tem acesso completo ao Firestore.', 'success');
                    } catch {
                      onNotify('Não foi possível autorizar o UID', undefined, 'error');
                    } finally {
                      setAuthorizingUid(false);
                    }
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <input
                    type="text"
                    required
                    value={delegateUid}
                    onChange={(e) => setDelegateUid(e.target.value)}
                    placeholder="Cole aqui o UID do usuário admin@x.com"
                    className="flex-1 rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white focus:border-[#FF6B00] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={authorizingUid}
                    className="rounded-lg bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#e86100] disabled:opacity-60"
                  >
                    {authorizingUid ? 'Autorizando...' : 'Autorizar UID no Firestore'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
