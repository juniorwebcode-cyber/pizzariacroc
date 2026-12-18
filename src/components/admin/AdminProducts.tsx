import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { removeProduct, upsertProduct } from '@/src/lib/firestoreService';
import { formatBRL } from '@/src/lib/format';
import { isJsonResponse } from '@/src/lib/localStoreFallback';
import type { Product, ProductCategory } from '@/src/types/store';

interface AdminProductsProps {
  products: Product[];
  getAuthToken: () => Promise<string | null>;
  onSaveLocalFallback: (nextProducts: Product[]) => Promise<void>;
  hasFirebaseAdmin: boolean;
  onChanged: () => Promise<void>;
  onNotify: (title: string, description?: string, variant?: 'success' | 'error' | 'info') => void;
}

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  pizza_flavor: 'Sabores de Pizza',
  pizza_crust: 'Bordas',
  pizza_topping: 'Complementos / Adicionais',
  beverage: 'Bebidas',
};

export const AdminProducts: React.FC<AdminProductsProps> = ({
  products,
  getAuthToken,
  onSaveLocalFallback,
  hasFirebaseAdmin,
  onChanged,
  onNotify,
}) => {
  const [catTab, setCatTab] = useState<ProductCategory>('pizza_flavor');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => p.category === catTab)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q)
      )
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [products, catTab, search]);

  const openNew = () => {
    setIsNew(true);
    setEditing({
      id: '',
      name: '',
      description: '',
      category: catTab,
      subcategory: catTab === 'beverage' ? 'Refrigerantes' : 'Tradicionais',
      price: 0,
      imageUrl: '',
      active: true,
      stockEnabled: false,
      stockQty: 0,
      sortOrder: filtered.length + 1,
    });
  };

  const openEdit = (product: Product) => {
    setIsNew(false);
    setEditing({ ...product });
  };

  const handleFileUpload = async (file: File) => {
    if (!editing) return;
    if (file.size > 3.5 * 1024 * 1024) {
      onNotify('Arquivo muito grande', 'Escolha uma imagem de até 3,5 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
        reader.readAsDataURL(file);
      });

      const token = await getAuthToken();
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ filename: file.name, dataUrl }),
      });
      if (!res.ok || !isJsonResponse(res)) throw new Error('Falha no upload');
      const data = (await res.json()) as { url: string };
      setEditing({ ...editing, imageUrl: data.url });
      onNotify('Imagem enviada!', 'URL salva no produto.', 'success');
    } catch {
      onNotify('Erro ao enviar imagem', 'Você também pode colar uma URL direta.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    try {
      if (hasFirebaseAdmin) {
        await upsertProduct(editing, isNew);
        await onChanged();
      } else {
        const nextItem: Product = isNew
          ? { ...editing, id: `prod_${Date.now().toString(36)}` }
          : editing;
        const nextList = isNew
          ? [...products, nextItem]
          : products.map((p) => (p.id === nextItem.id ? nextItem : p));
        await onSaveLocalFallback(nextList);
      }
      setEditing(null);
      onNotify(isNew ? 'Produto criado!' : 'Produto atualizado!', editing.name, 'success');
    } catch {
      onNotify('Erro ao salvar produto', 'Tente novamente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (product: Product) => {
    try {
      if (hasFirebaseAdmin) {
        await upsertProduct({ ...product, active: !product.active }, false);
        await onChanged();
      } else {
        const nextList = products.map((p) =>
          p.id === product.id ? { ...p, active: !p.active } : p
        );
        await onSaveLocalFallback(nextList);
      }
      onNotify(
        product.active ? 'Produto desativado' : 'Produto ativado',
        product.name,
        'info'
      );
    } catch {
      onNotify('Erro ao atualizar status', undefined, 'error');
    }
  };

  const handleDelete = async (product: Product) => {
    try {
      if (hasFirebaseAdmin) {
        await removeProduct(product.id);
        await onChanged();
      } else {
        const nextList = products.filter((p) => p.id !== product.id);
        await onSaveLocalFallback(nextList);
      }
      onNotify('Produto removido', product.name, 'info');
    } catch {
      onNotify('Erro ao remover produto', undefined, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#2E2824] bg-[#1A1715] p-1">
          {(Object.keys(CATEGORY_LABELS) as ProductCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatTab(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                catTab === cat ? 'bg-[#FF6B00] text-white' : 'text-[#A89F97] hover:text-white'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B9188]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar..."
              className="w-48 rounded-lg border border-[#2E2824] bg-[#1A1715] py-2 pl-9 pr-3 text-xs text-white placeholder-[#7A7068] focus:border-[#FF6B00] focus:outline-none sm:w-60"
            />
          </div>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#e86100] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Novo Item
          </button>
        </div>
      </div>

      {/* Product Table */}
      <div className="overflow-hidden rounded-xl border border-[#2E2824] bg-[#1A1715]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#2A2420] bg-[#14110F] text-[#A89F97]">
              <tr>
                <th className="px-4 py-3 font-semibold">Nome</th>
                <th className="px-4 py-3 font-semibold">Subcategoria / Descrição</th>
                <th className="px-4 py-3 text-right font-semibold">Preço</th>
                <th className="px-4 py-3 font-semibold">Estoque</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26201C]">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-[#211C19]">
                  <td className="px-4 py-3 font-semibold text-white whitespace-nowrap">
                    {p.name}
                  </td>
                  <td className="px-4 py-3 max-w-md text-[#A89F97]">
                    <span className="truncate block">
                      {p.description || p.subcategory || '—'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-[#FF6B00] tabular-nums whitespace-nowrap">
                    {formatBRL(p.price)}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#C8BEB6] tabular-nums">
                    {p.stockEnabled ? `${p.stockQty ?? 0} un.` : 'Livre'}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(p)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                        p.active
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-neutral-700/40 text-neutral-400'
                      }`}
                    >
                      {p.active ? 'Ativo' : 'Inativo'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="mr-2 rounded p-1.5 text-[#C8BEB6] hover:bg-[#2E2824] hover:text-white"
                      aria-label="Editar"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="rounded p-1.5 text-[#8E847B] hover:bg-[#2E2824] hover:text-[#DC2626]"
                      aria-label="Remover"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Create Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-xl border border-[#322B26] bg-[#161311] p-6 text-[#F5F2EE] shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#2A2420] pb-3">
              <h3 className="font-display text-lg font-bold text-white">
                {isNew ? 'Novo Produto' : `Editar: ${editing.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded p-1 text-[#A89F97] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#D4CBC4]">Nome *</label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D4CBC4]">Categoria</label>
                <select
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({ ...editing, category: e.target.value as ProductCategory })
                  }
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                >
                  {(Object.keys(CATEGORY_LABELS) as ProductCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D4CBC4]">Preço (R$) *</label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 font-mono text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D4CBC4]">Subcategoria</label>
                <input
                  type="text"
                  maxLength={40}
                  value={editing.subcategory || ''}
                  onChange={(e) => setEditing({ ...editing, subcategory: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#D4CBC4]">Ordem</label>
                <input
                  type="number"
                  min="0"
                  value={editing.sortOrder}
                  onChange={(e) =>
                    setEditing({ ...editing, sortOrder: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 font-mono text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#D4CBC4]">Descrição / Ingredientes</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={editing.description || ''}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#1C1816] p-2.5 text-sm text-white focus:border-[#FF6B00] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#D4CBC4]">Imagem (URL ou Upload)</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    maxLength={500}
                    value={editing.imageUrl || ''}
                    onChange={(e) => setEditing({ ...editing, imageUrl: e.target.value })}
                    placeholder="https://... ou faça upload"
                    className="flex-1 rounded-lg border border-[#2E2824] bg-[#1C1816] px-3 py-2 text-xs text-white focus:border-[#FF6B00] focus:outline-none"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#342D28] bg-[#241F1C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#2F2824]">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? 'Enviando...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="prod-active"
                  type="checkbox"
                  checked={editing.active}
                  onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  className="h-4 w-4 accent-[#FF6B00]"
                />
                <label htmlFor="prod-active" className="text-xs font-medium text-white">
                  Produto ativo no cardápio
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="prod-stock-en"
                  type="checkbox"
                  checked={Boolean(editing.stockEnabled)}
                  onChange={(e) =>
                    setEditing({ ...editing, stockEnabled: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#FF6B00]"
                />
                <label htmlFor="prod-stock-en" className="text-xs font-medium text-white">
                  Controlar estoque
                </label>
                {editing.stockEnabled && (
                  <input
                    type="number"
                    min="0"
                    value={editing.stockQty ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, stockQty: Number(e.target.value) })
                    }
                    className="ml-2 w-20 rounded border border-[#2E2824] bg-[#1C1816] px-2 py-1 font-mono text-xs text-white"
                  />
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#2A2420] pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#342D28] bg-[#241F1C] px-4 py-2 text-xs font-semibold text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#FF6B00] px-5 py-2 text-xs font-bold text-white hover:bg-[#e86100] disabled:opacity-60"
              >
                {saving ? 'Salvando...' : 'Salvar Produto'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
