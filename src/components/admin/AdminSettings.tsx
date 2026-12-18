import React, { useState } from 'react';
import { Plus, Save, Trash2, Upload } from 'lucide-react';
import {
  removeNeighborhood,
  saveStoreSettings,
  upsertNeighborhood,
} from '@/src/lib/firestoreService';
import { formatBRL } from '@/src/lib/format';
import { isJsonResponse } from '@/src/lib/localStoreFallback';
import type { Neighborhood, PaymentMethod, StoreSettings } from '@/src/types/store';

interface AdminSettingsProps {
  mode: 'delivery' | 'site';
  settings: StoreSettings;
  neighborhoods: Neighborhood[];
  hasFirebaseAdmin: boolean;
  getAuthToken: () => Promise<string | null>;
  onSaveSettingsFallback: (next: StoreSettings) => Promise<void>;
  onSaveNeighborhoodsFallback: (next: Neighborhood[]) => Promise<void>;
  onSettingsSaved: (next: StoreSettings) => void;
  onNeighborhoodsChanged: () => Promise<void>;
  onNotify: (title: string, description?: string, variant?: 'success' | 'error' | 'info') => void;
}

const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'PIX',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Dinheiro',
];

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  mode,
  settings,
  neighborhoods,
  hasFirebaseAdmin,
  getAuthToken,
  onSaveSettingsFallback,
  onSaveNeighborhoodsFallback,
  onSettingsSaved,
  onNeighborhoodsChanged,
  onNotify,
}) => {
  const [form, setForm] = useState<StoreSettings>({ ...settings });
  const [saving, setSaving] = useState(false);

  // New neighborhood state
  const [newNbName, setNewNbName] = useState('');
  const [newNbFee, setNewNbFee] = useState('10');
  const [newNbMin, setNewNbMin] = useState('45');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (hasFirebaseAdmin) {
        await saveStoreSettings(form);
      } else {
        await onSaveSettingsFallback(form);
      }
      onSettingsSaved(form);
      onNotify('Configurações salvas!', undefined, 'success');
    } catch {
      onNotify('Erro ao salvar configurações', undefined, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddNeighborhood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNbName.trim()) return;
    try {
      const createdNb: Neighborhood = {
        id: `nb_${Date.now().toString(36)}`,
        name: newNbName.trim(),
        fee: Math.max(0, Number(newNbFee) || 0),
        active: true,
        estimatedMinutes: Math.max(10, Number(newNbMin) || 45),
      };
      if (hasFirebaseAdmin) {
        await upsertNeighborhood(createdNb, true);
        await onNeighborhoodsChanged();
      } else {
        await onSaveNeighborhoodsFallback([...neighborhoods, createdNb]);
      }
      setNewNbName('');
      onNotify('Bairro adicionado!', undefined, 'success');
    } catch {
      onNotify('Erro ao adicionar bairro', undefined, 'error');
    }
  };

  const handleUpdateNeighborhoodFee = async (nb: Neighborhood, nextFee: number) => {
    try {
      const clampedFee = Math.max(0, nextFee);
      if (hasFirebaseAdmin) {
        await upsertNeighborhood({ ...nb, fee: clampedFee }, false);
        await onNeighborhoodsChanged();
      } else {
        await onSaveNeighborhoodsFallback(
          neighborhoods.map((item) =>
            item.id === nb.id ? { ...item, fee: clampedFee } : item
          )
        );
      }
      onNotify('Taxa atualizada', `${nb.name}: ${formatBRL(clampedFee)}`, 'success');
    } catch {
      onNotify('Erro ao atualizar taxa', undefined, 'error');
    }
  };

  const handleToggleNeighborhood = async (nb: Neighborhood) => {
    try {
      if (hasFirebaseAdmin) {
        await upsertNeighborhood({ ...nb, active: !nb.active }, false);
        await onNeighborhoodsChanged();
      } else {
        await onSaveNeighborhoodsFallback(
          neighborhoods.map((item) =>
            item.id === nb.id ? { ...item, active: !item.active } : item
          )
        );
      }
    } catch {
      onNotify('Erro ao alterar status do bairro', undefined, 'error');
    }
  };

  const handleDeleteNeighborhood = async (nb: Neighborhood) => {
    try {
      if (hasFirebaseAdmin) {
        await removeNeighborhood(nb.id);
        await onNeighborhoodsChanged();
      } else {
        await onSaveNeighborhoodsFallback(
          neighborhoods.filter((item) => item.id !== nb.id)
        );
      }
      onNotify('Bairro removido', nb.name, 'info');
    } catch {
      onNotify('Erro ao remover bairro', undefined, 'error');
    }
  };

  const handleImageUpload = async (field: 'logoUrl' | 'bannerUrl', file: File) => {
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
      if (!res.ok || !isJsonResponse(res)) throw new Error('Upload failed');
      const data = (await res.json()) as { url: string };
      setForm((prev) => ({ ...prev, [field]: data.url }));
      onNotify('Imagem carregada!', 'Clique em Salvar Configurações para aplicar.', 'success');
    } catch {
      onNotify('Falha no upload', 'Você também pode colar o link da imagem.', 'error');
    }
  };

  if (mode === 'delivery') {
    return (
      <div className="space-y-6">
        {/* Operating Hours & Payment Settings */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#2A2420] pb-3">
            <h3 className="font-display text-base font-bold text-white">
              Configurações de Delivery e Horário
            </h3>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#e86100]"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Abertura</label>
              <input
                type="time"
                value={form.openTime}
                onChange={(e) => setForm({ ...form, openTime: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Fechamento</label>
              <input
                type="time"
                value={form.closeTime}
                onChange={(e) => setForm({ ...form, closeTime: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Tempo Entrega (min)</label>
              <input
                type="number"
                value={form.avgDeliveryMinutes}
                onChange={(e) =>
                  setForm({ ...form, avgDeliveryMinutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Tempo Retirada (min)</label>
              <input
                type="number"
                value={form.avgPickupMinutes}
                onChange={(e) =>
                  setForm({ ...form, avgPickupMinutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">
              Formas de Pagamento Aceitas
            </label>
            <div className="mt-2 flex flex-wrap gap-3">
              {ALL_PAYMENT_METHODS.map((pm) => {
                const checked = form.acceptedPaymentMethods.includes(pm);
                return (
                  <label key={pm} className="inline-flex items-center gap-2 text-xs text-white">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? form.acceptedPaymentMethods.filter((m) => m !== pm)
                          : [...form.acceptedPaymentMethods, pm];
                        if (next.length > 0) {
                          setForm({ ...form, acceptedPaymentMethods: next });
                        }
                      }}
                      className="h-4 w-4 accent-[#FF6B00]"
                    />
                    {pm}
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">
              Mensagem Automática de Confirmação
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={form.autoConfirmationMessage}
              onChange={(e) =>
                setForm({ ...form, autoConfirmationMessage: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] p-2.5 text-xs text-white"
            />
          </div>
        </form>

        {/* Neighborhoods CRUD */}
        <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white">
            Bairros & Taxas de Entrega ({neighborhoods.length})
          </h3>

          <form onSubmit={handleAddNeighborhood} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              type="text"
              required
              value={newNbName}
              onChange={(e) => setNewNbName(e.target.value)}
              placeholder="Nome do bairro / condomínio"
              className="sm:col-span-2 rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              required
              min="0"
              step="0.5"
              value={newNbFee}
              onChange={(e) => setNewNbFee(e.target.value)}
              placeholder="Taxa (R$)"
              className="rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#e86100]"
            >
              <Plus className="h-4 w-4" />
              Adicionar Bairro
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#2A2420] text-[#A89F97]">
                <tr>
                  <th className="py-2.5 font-semibold">Bairro / Condomínio</th>
                  <th className="py-2.5 font-semibold">Taxa (R$)</th>
                  <th className="py-2.5 font-semibold">Status</th>
                  <th className="py-2.5 text-right font-semibold">Remover</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26201C]">
                {neighborhoods.map((nb) => (
                  <tr key={nb.id}>
                    <td className="py-2.5 font-medium text-white">{nb.name}</td>
                    <td className="py-2.5">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        defaultValue={nb.fee}
                        onBlur={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isNaN(val) && val !== nb.fee) {
                            handleUpdateNeighborhoodFee(nb, val);
                          }
                        }}
                        className="w-24 rounded border border-[#2E2824] bg-[#12100E] px-2 py-1 font-mono text-xs text-[#FF6B00]"
                      />
                    </td>
                    <td className="py-2.5">
                      <button
                        type="button"
                        onClick={() => handleToggleNeighborhood(nb)}
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          nb.active
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-neutral-700/40 text-neutral-400'
                        }`}
                      >
                        {nb.active ? 'Ativo' : 'Pausado'}
                      </button>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteNeighborhood(nb)}
                        className="rounded p-1 text-[#8E847B] hover:text-[#DC2626]"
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
      </div>
    );
  }

  // Site, Appearance, Status, Socials & SEO
  return (
    <form onSubmit={handleSaveSettings} className="space-y-6">
      <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#2A2420] pb-3">
          <h3 className="font-display text-base font-bold text-white">
            Identidade, Status e Cores do Site
          </h3>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-2 text-xs font-bold text-white hover:bg-[#e86100]"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Salvando...' : 'Salvar Alterações'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Nome da Pizzaria</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Modo de Status da Loja</label>
            <select
              value={form.storeStatusMode}
              onChange={(e) =>
                setForm({
                  ...form,
                  storeStatusMode: e.target.value as StoreSettings['storeStatusMode'],
                })
              }
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            >
              <option value="open">Forçar Loja Aberta</option>
              <option value="closed">Forçar Loja Fechada</option>
              <option value="auto">Automático pelo Horário ({form.openTime}–{form.closeTime})</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Texto Aberta</label>
            <input
              type="text"
              value={form.statusOpenText}
              onChange={(e) => setForm({ ...form, statusOpenText: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Texto Fechada</label>
            <input
              type="text"
              value={form.statusClosedText}
              onChange={(e) => setForm({ ...form, statusClosedText: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#D4CBC4]">Endereço</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>

          {/* Colors */}
          <div className="grid grid-cols-3 gap-3 sm:col-span-2">
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Topo (Header)</label>
              <input
                type="color"
                value={form.headerBgColor}
                onChange={(e) => setForm({ ...form, headerBgColor: e.target.value })}
                className="mt-1 h-9 w-full cursor-pointer rounded border border-[#2E2824] bg-[#12100E]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Cor Principal</label>
              <input
                type="color"
                value={form.primaryColor}
                onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                className="mt-1 h-9 w-full cursor-pointer rounded border border-[#2E2824] bg-[#12100E]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#D4CBC4]">Vermelho Quente</label>
              <input
                type="color"
                value={form.accentColor}
                onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                className="mt-1 h-9 w-full cursor-pointer rounded border border-[#2E2824] bg-[#12100E]"
              />
            </div>
          </div>

          {/* Logo & Banner */}
          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Logo URL</label>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                className="flex-1 rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#342D28] bg-[#241F1C] px-2.5 py-2 text-xs text-white">
                <Upload className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload('logoUrl', f);
                  }}
                />
              </label>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Banner Capa URL</label>
            <div className="mt-1 flex gap-2">
              <input
                type="text"
                value={form.bannerUrl}
                onChange={(e) => setForm({ ...form, bannerUrl: e.target.value })}
                className="flex-1 rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#342D28] bg-[#241F1C] px-2.5 py-2 text-xs text-white">
                <Upload className="h-3.5 w-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImageUpload('bannerUrl', f);
                  }}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Socials & SEO */}
      <div className="rounded-xl border border-[#2E2824] bg-[#1A1715] p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-white">
          Redes Sociais & SEO
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D4CBC4]">WhatsApp (somente números)</label>
              <input
                type="checkbox"
                checked={form.whatsappActive}
                onChange={(e) => setForm({ ...form, whatsappActive: e.target.checked })}
                className="accent-[#FF6B00]"
              />
            </div>
            <input
              type="text"
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              className="w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D4CBC4]">Instagram URL</label>
              <input
                type="checkbox"
                checked={form.instagramActive}
                onChange={(e) => setForm({ ...form, instagramActive: e.target.checked })}
                className="accent-[#FF6B00]"
              />
            </div>
            <input
              type="text"
              value={form.instagramUrl}
              onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
              className="w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D4CBC4]">Facebook URL</label>
              <input
                type="checkbox"
                checked={form.facebookActive}
                onChange={(e) => setForm({ ...form, facebookActive: e.target.checked })}
                className="accent-[#FF6B00]"
              />
            </div>
            <input
              type="text"
              value={form.facebookUrl}
              onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
              className="w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#D4CBC4]">TikTok URL</label>
              <input
                type="checkbox"
                checked={form.tiktokActive}
                onChange={(e) => setForm({ ...form, tiktokActive: e.target.checked })}
                className="accent-[#FF6B00]"
              />
            </div>
            <input
              type="text"
              value={form.tiktokUrl}
              onChange={(e) => setForm({ ...form, tiktokUrl: e.target.value })}
              className="w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              id="float-wa"
              type="checkbox"
              checked={form.showFloatingWhatsApp}
              onChange={(e) => setForm({ ...form, showFloatingWhatsApp: e.target.checked })}
              className="h-4 w-4 accent-[#FF6B00]"
            />
            <label htmlFor="float-wa" className="text-xs font-medium text-white">
              Exibir botão flutuante do WhatsApp no canto da tela
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Título SEO</label>
            <input
              type="text"
              maxLength={100}
              value={form.seoTitle}
              onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#D4CBC4]">Meta Descrição SEO</label>
            <input
              type="text"
              maxLength={240}
              value={form.seoDescription}
              onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#2E2824] bg-[#12100E] px-3 py-2 text-xs text-white"
            />
          </div>
        </div>
      </div>
    </form>
  );
};
