import type { Order, StoreSettings } from '@/src/types/store';

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function isStoreCurrentlyOpen(settings: StoreSettings): boolean {
  if (settings.storeStatusMode === 'open') return true;
  if (settings.storeStatusMode === 'closed') return false;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const [openH, openM] = settings.openTime.split(':').map(Number);
  const [closeH, closeM] = settings.closeTime.split(':').map(Number);

  const openMinutes = openH * 60 + openM;
  const closeMinutes = closeH * 60 + closeM;

  if (closeMinutes >= openMinutes) {
    return currentMinutes >= openMinutes && currentMinutes <= closeMinutes;
  }
  return currentMinutes >= openMinutes || currentMinutes <= closeMinutes;
}

export function sanitizeId(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || `item_${Date.now()}`;
}

export function buildWhatsAppOrderLink(order: Order, whatsappNumber: string): string {
  const cleanPhone = whatsappNumber.replace(/\D/g, '') || '5561999999999';
  const lines: string[] = [
    `*NOVO PEDIDO - PIZZAS CROC*`,
    `Pedido: *${order.orderNumber}*`,
    `Cliente: ${order.customerName}`,
    `Telefone: ${order.customerPhone}`,
    `Modalidade: ${order.deliveryType === 'delivery' ? 'Entrega (Delivery)' : 'Retirada no Balcão'}`,
  ];

  if (order.deliveryType === 'delivery') {
    lines.push(`Bairro: ${order.neighborhoodName || '-'}`);
    lines.push(
      `Endereço: ${order.addressStreet || '-'}, Nº ${order.addressNumber || '-'}${
        order.addressComplement ? ` (${order.addressComplement})` : ''
      }`
    );
  }

  lines.push('', '*Itens:*');
  order.items.forEach((item) => {
    lines.push(`- ${item.quantity}x ${item.title} (${formatBRL(item.totalPrice)})`);
    if (item.subtitle) lines.push(`  _${item.subtitle}_`);
    if (item.notes) lines.push(`  Obs: ${item.notes}`);
  });

  lines.push(
    '',
    `Subtotal: ${formatBRL(order.subtotal)}`,
    `Taxa de Entrega: ${formatBRL(order.deliveryFee)}`,
    `*Total: ${formatBRL(order.total)}*`,
    `Pagamento: ${order.paymentMethod}${
      order.paymentMethod === 'Dinheiro' && order.changeFor ? ` (Troco para ${formatBRL(order.changeFor)})` : ''
    }`
  );

  if (order.notes) {
    lines.push(`Obs. gerais: ${order.notes}`);
  }

  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}
