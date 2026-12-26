import React, { useState } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2, PlugZap } from 'lucide-react';
import type { ProviderConfigPublic, ProviderType, UsageUnit } from '@shared/types';
import { apiRequest } from '@/lib/api';

type AddableType = Exclude<ProviderType, 'antigravity'>;

const PROVIDER_TYPES: Array<{ id: AddableType; label: string; hint: string }> = [
  { id: 'openrouter', label: 'OpenRouter', hint: 'Live: GET /api/v1/key & /credits' },
  { id: 'deepseek', label: 'DeepSeek', hint: 'Live: số dư USD/CNY (/user/balance)' },
  { id: 'openai', label: 'OpenAI (Admin)', hint: 'Ước tính: ngân sách tháng trừ chi phí' },
  { id: 'anthropic', label: 'Anthropic (Admin)', hint: 'Ước tính: ngân sách tháng trừ chi phí' },
  { id: 'custom', label: 'Custom JSON API', hint: 'Live: tuỳ chỉnh URL, header, JSON path' },
  { id: 'manual', label: 'Manual (Nhập tay)', hint: 'Gemini API, gói web, tự đếm ngược reset' },
];

export const AddProviderModal: React.FC<{
  editing?: ProviderConfigPublic | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ editing, onClose, onSaved }) => {
  const [type, setType] = useState<AddableType>(editing?.type ?? 'openrouter');
  const [name, setName] = useState(editing?.name ?? '');
  const [apiKey, setApiKey] = useState('');
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(
    String(editing?.monthlyBudgetUsd ?? 20)
  );
  const [topUpAmount, setTopUpAmount] = useState(
    editing?.topUpAmount ? String(editing.topUpAmount) : ''
  );
  const [topUpCurrency, setTopUpCurrency] = useState<'USD' | 'CNY'>(
    editing?.topUpCurrency ?? 'USD'
  );

  // Custom
  const [customUrl, setCustomUrl] = useState(editing?.custom?.url ?? '');
  const [customHeaders, setCustomHeaders] = useState(
    editing?.custom?.headers
      ? JSON.stringify(editing.custom.headers)
      : '{"Authorization":"Bearer {{KEY}}"}'
  );
  const [remainingPath, setRemainingPath] = useState(
    editing?.custom?.remainingPath ?? 'data.remaining'
  );
  const [limitPath, setLimitPath] = useState(editing?.custom?.limitPath ?? 'data.limit');
  const [resetPath, setResetPath] = useState(editing?.custom?.resetPath ?? '');
  const [customUnit, setCustomUnit] = useState<UsageUnit>(editing?.custom?.unit ?? 'usd');
  const [customMode, setCustomMode] = useState<'remaining' | 'used'>(
    editing?.custom?.mode ?? 'remaining'
  );

  // Manual
  const [manualLimit, setManualLimit] = useState(String(editing?.manual?.limit ?? 100));
  const [manualUsed, setManualUsed] = useState(String(editing?.manual?.used ?? 0));
  const [manualUnit, setManualUnit] = useState<UsageUnit>(editing?.manual?.unit ?? 'requests');
  const [resetCycle, setResetCycle] = useState<
    '5h' | 'daily' | 'weekly' | 'monthly' | 'custom_hours'
  >(editing?.manual?.resetCycle ?? 'monthly');
  const [customHours, setCustomHours] = useState(String(editing?.manual?.customHours ?? 24));

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildPayload = () => {
    let parsedHeaders: Record<string, string> = {};
    if (type === 'custom') {
      parsedHeaders = JSON.parse(customHeaders || '{}') as Record<string, string>;
    }
    return {
      id: editing?.id,
      type,
      name: name.trim() || PROVIDER_TYPES.find((p) => p.id === type)?.label || type,
      apiKey: apiKey.trim() || undefined,
      enabled: true,
      monthlyBudgetUsd:
        type === 'openai' || type === 'anthropic' ? Number(monthlyBudgetUsd) || 20 : undefined,
      topUpAmount:
        type === 'deepseek' && topUpAmount.trim() ? Number(topUpAmount) : undefined,
      topUpCurrency: type === 'deepseek' ? topUpCurrency : undefined,
      custom:
        type === 'custom'
          ? {
              url: customUrl.trim(),
              method: 'GET' as const,
              headers: parsedHeaders,
              remainingPath: remainingPath.trim(),
              limitPath: limitPath.trim() || undefined,
              resetPath: resetPath.trim() || undefined,
              unit: customUnit,
              mode: customMode,
            }
          : undefined,
      manual:
        type === 'manual'
          ? {
              limit: Number(manualLimit) || 100,
              used: Number(manualUsed) || 0,
              unit: manualUnit,
              resetCycle,
              customHours: resetCycle === 'custom_hours' ? Number(customHours) || 24 : undefined,
              nextResetAt: editing?.manual?.nextResetAt || new Date().toISOString(),
            }
          : undefined,
    };
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const payload = buildPayload();
      const res = await apiRequest<{ ok: boolean; summary: string; error?: string }>(
        '/api/providers/test',
        {
          method: 'POST',
          auth: true,
          body: JSON.stringify(payload),
        }
      );
      setTestResult({
        ok: res.ok,
        msg: res.ok ? res.summary : res.error || 'Kết nối thất bại',
      });
    } catch (e) {
      setTestResult({
        ok: false,
        msg: e instanceof Error ? e.message : 'Lỗi kiểm tra kết nối',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = buildPayload();
      if (editing) {
        await apiRequest(`/api/providers/${editing.id}`, {
          method: 'PUT',
          auth: true,
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/providers', {
          method: 'POST',
          auth: true,
          body: JSON.stringify(payload),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được provider');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-[460px] max-w-full max-h-[86vh] overflow-y-auto thin-scroll rounded-[22px] border border-white/15 p-5 shadow-2xl flex flex-col gap-3"
        style={{
          background: 'linear-gradient(160deg, rgba(19, 39, 49, 0.98) 0%, rgba(11, 21, 28, 0.99) 100%)',
        }}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-white">
            {editing ? `Chỉnh sửa: ${editing.name}` : '+ Thêm model / provider'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#a9bcc1] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PROVIDER_TYPES.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={Boolean(editing)}
              onClick={() => {
                setType(p.id);
                setTestResult(null);
              }}
              className={`text-left p-2 rounded-xl border text-[11px] transition-all ${
                editing ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
              } ${
                type === p.id
                  ? 'bg-[#b3e1ff]/20 border-[#b3e1ff]/50 text-white'
                  : 'bg-white/5 border-white/10 text-[#c5d6da] hover:bg-white/10'
              }`}
            >
              <div className="font-semibold">{p.label}</div>
              <div className="text-[9px] text-[#a9bcc1] mt-0.5 leading-tight">{p.hint}</div>
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[10.5px] text-[#a9bcc1]">Tên hiển thị</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={PROVIDER_TYPES.find((p) => p.id === type)?.label}
            className="h-[34px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none focus:border-[#b3e1ff]/60"
          />
        </label>

        {type !== 'manual' && (
          <label className="flex flex-col gap-1">
            <span className="text-[10.5px] text-[#a9bcc1]">
              API Key {editing?.hasKey ? `(đã lưu ${editing.maskedKey}, để trống nếu giữ nguyên)` : '(chỉ lưu trong .env backend)'}
            </span>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                type === 'openai' || type === 'anthropic'
                  ? 'sk-admin-... (cần Admin key)'
                  : 'sk-...'
              }
              className="h-[34px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none focus:border-[#b3e1ff]/60"
            />
          </label>
        )}

        {(type === 'openai' || type === 'anthropic') && (
          <label className="flex flex-col gap-1">
            <span className="text-[10.5px] text-[#a9bcc1]">Ngân sách tháng (USD)</span>
            <input
              type="number"
              step="0.01"
              value={monthlyBudgetUsd}
              onChange={(e) => setMonthlyBudgetUsd(e.target.value)}
              className="h-[34px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none tabular-nums"
            />
          </label>
        )}

        {type === 'deepseek' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#a9bcc1]">Mức đã nạp (tuỳ chọn, để tính %)</span>
              <input
                type="number"
                step="0.01"
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                placeholder="VD: 10"
                className="h-[34px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#a9bcc1]">Tiền tệ</span>
              <select
                value={topUpCurrency}
                onChange={(e) => setTopUpCurrency(e.target.value as 'USD' | 'CNY')}
                className="h-[34px] px-2 rounded-xl bg-[#162731] border border-white/12 text-[11.5px] text-white outline-none"
              >
                <option value="USD">USD</option>
                <option value="CNY">CNY</option>
              </select>
            </label>
          </div>
        )}

        {type === 'custom' && (
          <div className="flex flex-col gap-2">
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://api.example.com/quota"
              className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none"
            />
            <textarea
              rows={2}
              value={customHeaders}
              onChange={(e) => setCustomHeaders(e.target.value)}
              placeholder='{"Authorization":"Bearer {{KEY}}"}'
              className="px-3 py-1.5 rounded-xl bg-white/8 border border-white/12 text-[10.5px] text-white font-mono outline-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <input
                type="text"
                value={remainingPath}
                onChange={(e) => setRemainingPath(e.target.value)}
                placeholder="remaining path"
                className="h-[30px] px-2 rounded-lg bg-white/8 border border-white/12 text-[10.5px] text-white outline-none"
              />
              <input
                type="text"
                value={limitPath}
                onChange={(e) => setLimitPath(e.target.value)}
                placeholder="limit path"
                className="h-[30px] px-2 rounded-lg bg-white/8 border border-white/12 text-[10.5px] text-white outline-none"
              />
              <input
                type="text"
                value={resetPath}
                onChange={(e) => setResetPath(e.target.value)}
                placeholder="reset path"
                className="h-[30px] px-2 rounded-lg bg-white/8 border border-white/12 text-[10.5px] text-white outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={customMode}
                onChange={(e) => setCustomMode(e.target.value as 'remaining' | 'used')}
                className="h-[30px] px-2 rounded-lg bg-[#162731] border border-white/12 text-[10.5px] text-white outline-none"
              >
                <option value="remaining">Giá trị là phần còn lại</option>
                <option value="used">Giá trị là phần đã dùng</option>
              </select>
              <select
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as UsageUnit)}
                className="h-[30px] px-2 rounded-lg bg-[#162731] border border-white/12 text-[10.5px] text-white outline-none"
              >
                <option value="usd">USD</option>
                <option value="cny">CNY</option>
                <option value="tokens">Tokens</option>
                <option value="requests">Requests</option>
                <option value="pct">%</option>
              </select>
            </div>
          </div>
        )}

        {type === 'manual' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#a9bcc1]">Hạn mức (Limit)</span>
              <input
                type="number"
                step="any"
                value={manualLimit}
                onChange={(e) => setManualLimit(e.target.value)}
                className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#a9bcc1]">Đã dùng (Used)</span>
              <input
                type="number"
                step="any"
                value={manualUsed}
                onChange={(e) => setManualUsed(e.target.value)}
                className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#a9bcc1]">Đơn vị</span>
              <select
                value={manualUnit}
                onChange={(e) => setManualUnit(e.target.value as UsageUnit)}
                className="h-[32px] px-2 rounded-xl bg-[#162731] border border-white/12 text-[11px] text-white outline-none"
              >
                <option value="requests">Requests</option>
                <option value="tokens">Tokens</option>
                <option value="usd">USD</option>
                <option value="cny">CNY</option>
                <option value="pct">%</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10.5px] text-[#a9bcc1]">Chu kỳ reset</span>
              <select
                value={resetCycle}
                onChange={(e) =>
                  setResetCycle(
                    e.target.value as '5h' | 'daily' | 'weekly' | 'monthly' | 'custom_hours'
                  )
                }
                className="h-[32px] px-2 rounded-xl bg-[#162731] border border-white/12 text-[11px] text-white outline-none"
              >
                <option value="5h">5 giờ</option>
                <option value="daily">Hàng ngày</option>
                <option value="weekly">Hàng tuần</option>
                <option value="monthly">Hàng tháng</option>
                <option value="custom_hours">Tuỳ chỉnh (giờ)</option>
              </select>
            </label>
            {resetCycle === 'custom_hours' && (
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[10.5px] text-[#a9bcc1]">Số giờ mỗi chu kỳ</span>
                <input
                  type="number"
                  value={customHours}
                  onChange={(e) => setCustomHours(e.target.value)}
                  className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none tabular-nums"
                />
              </label>
            )}
          </div>
        )}

        {testResult && (
          <div
            className={`p-2.5 rounded-xl border text-[11px] flex items-start gap-2 ${
              testResult.ok
                ? 'bg-[#a8eeb8]/12 border-[#a8eeb8]/35 text-[#d7ffe0]'
                : 'bg-[#e89a9a]/12 border-[#e89a9a]/35 text-[#ffd0d0]'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#a8eeb8]" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#e89a9a]" />
            )}
            <span>{testResult.msg}</span>
          </div>
        )}

        {error && <div className="text-[11px] text-[#e89a9a]">{error}</div>}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="glass-btn px-3 h-[36px] text-[11px] font-medium text-[#e3ecee] flex items-center gap-1.5 cursor-pointer"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <PlugZap className="w-3.5 h-3.5 text-[#b3e1ff]" />
            )}
            Kiểm tra kết nối
          </button>

          <button
            type="submit"
            disabled={saving}
            className="flex-1 h-[36px] rounded-xl bg-[#a8eeb8]/28 hover:bg-[#a8eeb8]/38 border border-[#a8eeb8]/45 text-[11.5px] font-semibold text-white cursor-pointer"
          >
            {saving ? 'Đang lưu...' : editing ? 'Cập nhật' : 'Lưu provider'}
          </button>
        </div>
      </form>
    </div>
  );
};
