import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { updateOrderStatusAdmin } from '@/src/lib/firestoreService';
import { formatBRL, toMillis } from '@/src/lib/format';
import { isJsonResponse, updateLocalAdminOrderStatus } from '@/src/lib/localStoreFallback';
import type { Order, OrderStatus } from '@/src/types/store';

interface AdminDashboardProps {
  orders: Order[];
  loading: boolean;
  hasFirebaseAdmin: boolean;
  getAuthToken: () => Promise<string | null>;
  onRefresh: () => void;
  onStatusUpdated: (orderId: string, status: OrderStatus) => void;
  onNotify: (title: string, description?: string, variant?: 'success' | 'error' | 'info') => void;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pendente',
  preparing: 'Em Preparo',
  delivering: 'Em Entrega',
  completed: 'Concluído',
  cancelled: 'Cancelado',
};

const STATUS_COLORS: Record<OrderStatus, string> = {
  pending: 'text-amber-300',
  preparing: 'text-sky-300',
  delivering: 'text-[#FF6B00]',
  completed: 'text-emerald-400',
  cancelled: 'text-[#DC2626]',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  orders,
  loading,
  hasFirebaseAdmin,
  getAuthToken,
  onRefresh,
  onStatusUpdated,
  onNotify,
}) => {
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('month');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    const cutoff =
      period === 'day'
        ? now - 24 * 60 * 60 * 1000
        : period === 'week'
        ? now - 7 * 24 * 60 * 60 * 1000
        : now - 30 * 24 * 60 * 60 * 1000;

    return orders.filter((o) => {
      const ms = toMillis(o.createdAt);
      return ms === 0 || ms >= cutoff;
    });
  }, [orders, period]);

  const metrics = useMemo(() => {
    const validOrders = filteredOrders.filter((o) => o.status !== 'cancelled');
    const revenue = validOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const completed = filteredOrders.filter((o) => o.status === 'completed').length;
    const avgTicket = validOrders.length > 0 ? revenue / validOrders.length : 0;
    const completionRate =
      filteredOrders.length > 0 ? (completed / filteredOrders.length) * 100 : 0;

    return {
      totalCount: filteredOrders.length,
      revenue,
      avgTicket,
      completionRate,
    };
  }, [filteredOrders]);

  const topProducts = useMemo(() => {
    const counts = new Map<string, { title: string; qty: number; revenue: number }>();
    filteredOrders
      .filter((o) => o.status !== 'cancelled')
      .forEach((order) => {
        order.items?.forEach((item) => {
          const prev = counts.get(item.title) || {
            title: item.title,
            qty: 0,
            revenue: 0,
          };
          prev.qty += item.quantity || 1;
          prev.revenue += item.totalPrice || 0;
          counts.set(item.title, prev);
        });
      });

    return Array.from(counts.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);
  }, [filteredOrders]);

  const chartBars = useMemo(() => {
    const days = 7;
    const buckets: { label: string; total: number }[] = [];
    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const dayKey = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      buckets.push({ label: dayKey, total: 0 });
    }

    filteredOrders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        const ms = toMillis(o.createdAt);
        if (!ms) return;
        const d = new Date(ms);
        const key = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        const bucket = buckets.find((b) => b.label === key);
        if (bucket) bucket.total += o.total || 0;
      });

    const maxVal = Math.max(100, ...buckets.map((b) => b.total));
    return buckets.map((b) => ({
      ...b,
      pct: Math.round((b.total / maxVal) * 100),
    }));
  }, [filteredOrders]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    try {
      if (hasFirebaseAdmin) {
        await updateOrderStatusAdmin(orderId, nextStatus);
      } else {
        updateLocalAdminOrderStatus(orderId, nextStatus);
        const token = await getAuthToken();
        const res = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ status: nextStatus }),
        }).catch(() => null);
        if (res && isJsonResponse(res) && !res.ok) {
          throw new Error('Falha no servidor');
        }
      }
      onStatusUpdated(orderId, nextStatus);
      onNotify('Status atualizado', STATUS_LABELS[nextStatus], 'success');
    } catch {
      onNotify('Erro ao atualizar status', 'Verifique suas permissões.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-[#2E2824] bg-[#1A1715] p-1">
          {([
            { id: 'day', label: 'Hoje' },
            { id: 'week', label: 'Últimos 7 dias' },
            { id: 'month', label: 'Últimos 30 dias' },
          ] as const).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                period === p.id ? 'bg-[#FF6B00] text-white' : 'text-[#A89F97] hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E2824] bg-[#1A1715] px-3 py-2 text-xs font-semibold text-white hover:border-[#FF6B00]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Atualizar Pedidos
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-4">
          <p className="text-xs text-[#A89F97]">Pedidos no período</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
            {metrics.totalCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-4">
          <p className="text-xs text-[#A89F97]">Faturamento bruto</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#FF6B00] tabular-nums">
            {formatBRL(metrics.revenue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-4">
          <p className="text-xs text-[#A89F97]">Ticket médio</p>
          <p className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
            {formatBRL(metrics.avgTicket)}
          </p>
        </div>
        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-4">
          <p className="text-xs text-[#A89F97]">Taxa de conclusão</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {metrics.completionRate.toFixed(0)}%
          </p>
        </div>
      </div>

      {/* Revenue Bar Chart + Top Products */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5 lg:col-span-2">
          <h3 className="font-display text-sm font-bold text-white">
            Faturamento dos Últimos 7 Dias
          </h3>
          <div className="mt-6 flex h-44 items-end gap-3">
            {chartBars.map((bar) => (
              <div key={bar.label} className="flex flex-1 flex-col items-center gap-2">
                <span className="font-mono text-[10px] text-[#A89F97] tabular-nums">
                  {bar.total > 0 ? formatBRL(bar.total) : '—'}
                </span>
                <div className="flex h-28 w-full items-end rounded-md bg-[#12100E] p-1">
                  <div
                    className="w-full rounded-sm bg-[#FF6B00] transition-all"
                    style={{ height: `${Math.max(4, bar.pct)}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-[#8E847B] tabular-nums">
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5">
          <h3 className="font-display text-sm font-bold text-white">
            Produtos Mais Vendidos
          </h3>
          {topProducts.length === 0 ? (
            <p className="mt-6 text-xs text-[#8E847B]">
              Ainda não há vendas registradas neste período.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {topProducts.map((item) => (
                <div
                  key={item.title}
                  className="flex items-center justify-between gap-2 border-b border-[#26201C] pb-2 text-xs last:border-0"
                >
                  <span className="truncate font-medium text-white">{item.title}</span>
                  <span className="font-mono font-bold text-[#FF6B00] tabular-nums shrink-0">
                    {item.qty}x · {formatBRL(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Orders Table */}
      <div className="overflow-hidden rounded-xl border border-[#2E2824] bg-[#1A1715]">
        <div className="border-b border-[#2A2420] px-5 py-4">
          <h3 className="font-display text-base font-bold text-white">
            Fila de Pedidos ({filteredOrders.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#2A2420] bg-[#14110F] text-[#A89F97]">
              <tr>
                <th className="px-4 py-3 font-semibold">Pedido</th>
                <th className="px-4 py-3 font-semibold">Cliente / Canal</th>
                <th className="px-4 py-3 font-semibold">Itens</th>
                <th className="px-4 py-3 font-semibold">Pagamento</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26201C]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#8E847B]">
                    Nenhum pedido encontrado neste período.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-[#211C19]">
                    <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{order.customerName}</p>
                      <p className="text-[11px] text-[#8E847B]">
                        {order.neighborhoodName || order.deliveryType} · {order.customerPhone}
                      </p>
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      {order.items?.map((it, idx) => (
                        <p key={idx} className="truncate text-[#D4CBC4]">
                          {it.quantity}x {it.title}
                        </p>
                      ))}
                    </td>
                    <td className="px-4 py-3 text-[#C8BEB6] whitespace-nowrap">
                      {order.paymentMethod}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#FF6B00] tabular-nums whitespace-nowrap">
                      {formatBRL(order.total)}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={updatingId === order.id}
                        value={order.status}
                        onChange={(e) =>
                          handleStatusChange(order.id, e.target.value as OrderStatus)
                        }
                        className={`rounded-md border border-[#342D28] bg-[#14110F] px-2 py-1 text-xs font-semibold focus:border-[#FF6B00] focus:outline-none ${
                          STATUS_COLORS[order.status]
                        }`}
                      >
                        {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((st) => (
                          <option key={st} value={st} className="text-white">
                            {STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
