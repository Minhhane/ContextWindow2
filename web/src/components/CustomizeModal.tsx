import React from 'react';
import { X, Eye, EyeOff, ArrowLeftRight, RotateCcw, Settings } from 'lucide-react';
import { useDashboardStore, type HomeCardId } from '@/store/dashboardStore';

const CARD_LABELS: Record<HomeCardId, string> = {
  purifier: 'Máy lọc không khí (Demo)',
  fan: 'Quạt Lumias F09 (Demo)',
  lights: 'Đèn phòng & Điều hòa (Demo)',
  pc: 'PC của bạn (Thật)',
};

export const CustomizeModal: React.FC = () => {
  const open = useDashboardStore((s) => s.customizeOpen);
  const setOpen = useDashboardStore((s) => s.setCustomizeOpen);
  const prefs = useDashboardStore((s) => s.prefs);
  const updatePrefs = useDashboardStore((s) => s.updatePrefs);
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  if (!open) return null;

  const toggleHidden = (id: HomeCardId) => {
    const next = prefs.hiddenCards.includes(id)
      ? prefs.hiddenCards.filter((c) => c !== id)
      : [...prefs.hiddenCards, id];
    updatePrefs({ hiddenCards: next });
  };

  const swapColumns = (a: HomeCardId, b: HomeCardId) => {
    const next = [...prefs.cardOrder];
    const ia = next.indexOf(a);
    const ib = next.indexOf(b);
    if (ia !== -1 && ib !== -1) {
      [next[ia], next[ib]] = [next[ib], next[ia]];
      updatePrefs({ cardOrder: next });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[400px] max-w-full rounded-[22px] border border-white/15 p-5 shadow-2xl"
        style={{
          background: 'linear-gradient(155deg, rgba(19, 39, 49, 0.97) 0%, rgba(11, 21, 28, 0.98) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[14px] font-semibold text-white">Tùy chỉnh Home</h3>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Swap Demo cards with AI Usage */}
        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#a8eeb8]/10 border border-[#a8eeb8]/25 mb-4 cursor-pointer">
          <div>
            <div className="text-[12px] font-semibold text-white">
              Thay Máy lọc &amp; Quạt bằng AI Usage
            </div>
            <div className="text-[10px] text-[#a9bcc1] mt-0.5">
              Hiển thị trực tiếp Antigravity Usage và AI Providers trên Home
            </div>
          </div>
          <input
            type="checkbox"
            checked={prefs.swapUsageOnHome}
            onChange={(e) => updatePrefs({ swapUsageOnHome: e.target.checked })}
            className="w-4 h-4 accent-[#a8eeb8] cursor-pointer"
          />
        </label>

        {/* Hide / Show */}
        <div className="text-[11px] font-semibold text-[#a9bcc1] mb-2">Ẩn / Hiện thẻ</div>
        <div className="flex flex-col gap-1.5 mb-4">
          {(['purifier', 'fan', 'lights', 'pc'] as HomeCardId[]).map((id) => {
            const hidden = prefs.hiddenCards.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => toggleHidden(id)}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/6 border border-white/10 hover:bg-white/10 cursor-pointer text-[11.5px]"
              >
                <span className={hidden ? 'text-[#a9bcc1] line-through' : 'text-white'}>
                  {prefs.swapUsageOnHome && id === 'purifier'
                    ? 'Antigravity Usage (Thật)'
                    : prefs.swapUsageOnHome && id === 'fan'
                      ? 'AI Providers Summary'
                      : CARD_LABELS[id]}
                </span>
                {hidden ? (
                  <EyeOff className="w-4 h-4 text-[#a9bcc1]" />
                ) : (
                  <Eye className="w-4 h-4 text-[#a8eeb8]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Quick Swap */}
        <div className="text-[11px] font-semibold text-[#a9bcc1] mb-2">Đổi chỗ nhanh</div>
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => swapColumns('purifier', 'fan')}
            className="glass-btn py-2 px-2.5 text-[10.5px] text-[#e3ecee] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Đổi 2 thẻ trên
          </button>
          <button
            type="button"
            onClick={() => swapColumns('lights', 'pc')}
            className="glass-btn py-2 px-2.5 text-[10.5px] text-[#e3ecee] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Đổi 2 thẻ dưới
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() =>
              updatePrefs({
                hiddenCards: [],
                cardOrder: ['purifier', 'fan', 'lights', 'pc'],
                swapUsageOnHome: false,
              })
            }
            className="w-full glass-btn py-2 text-[11px] text-[#a9bcc1] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Khôi phục bố cục mặc định
          </button>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setActivePage('settings');
            }}
            className="w-full glass-btn py-2 text-[11px] text-[#b3e1ff] hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" /> Mở cài đặt (Settings)
          </button>
        </div>
      </div>
    </div>
  );
};
