import React, { useEffect, useState } from 'react';
import { Save, MapPin, Shield, AlertTriangle, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';

export const SettingsPage: React.FC = () => {
  const config = useDashboardStore((s) => s.topics.config.data);
  const setCustomizeOpen = useDashboardStore((s) => s.setCustomizeOpen);
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  const [locName, setLocName] = useState('Bến Cát');
  const [lat, setLat] = useState('11.15');
  const [lon, setLon] = useState('106.60');
  const [lhmUrl, setLhmUrl] = useState('http://127.0.0.1:8085/data.json');
  const [powerEnabled, setPowerEnabled] = useState(true);
  const [icalUrl, setIcalUrl] = useState('');
  const [ytApiKey, setYtApiKey] = useState('');

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!config) return;
    setLocName(config.location.name);
    setLat(String(config.location.lat));
    setLon(String(config.location.lon));
    setLhmUrl(config.lhmUrl);
    setPowerEnabled(config.powerActionsEnabled);
  }, [config]);

  const useBrowserGeo = () => {
    if (!navigator.geolocation) {
      setMsg({ ok: false, text: 'Trình duyệt không hỗ trợ định vị' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(4));
        setLon(pos.coords.longitude.toFixed(4));
        setLocName('Vị trí hiện tại');
        setMsg({ ok: true, text: 'Đã lấy toạ độ từ trình duyệt — nhấn Lưu để áp dụng' });
      },
      () => setMsg({ ok: false, text: 'Không được cấp quyền vị trí' })
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await apiRequest('/api/config', {
        method: 'PUT',
        auth: true,
        body: JSON.stringify({
          location: {
            name: locName.trim() || 'Bến Cát',
            lat: Number(lat),
            lon: Number(lon),
            timezone: 'Asia/Ho_Chi_Minh',
          },
          lhmUrl: lhmUrl.trim(),
          powerActionsEnabled: powerEnabled,
          icalUrl: icalUrl.trim() || undefined,
          youtubeApiKey: ytApiKey.trim() || undefined,
        }),
      });
      setIcalUrl('');
      setYtApiKey('');
      setMsg({ ok: true, text: 'Đã lưu cấu hình thành công' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Lỗi lưu cấu hình' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className="h-full w-full flex flex-col gap-3 overflow-y-auto thin-scroll pr-1"
    >
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-white">Cài đặt (Settings)</h2>
          <div className="text-[10.5px] text-[#a9bcc1] mt-0.5">
            Key bí mật chỉ lưu ở <code className="text-white">.env</code> backend, không lộ ra frontend
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="h-[34px] px-4 rounded-xl bg-[#a8eeb8]/26 hover:bg-[#a8eeb8]/36 border border-[#a8eeb8]/45 text-[11.5px] font-semibold text-white flex items-center gap-1.5 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" /> {saving ? 'Đang lưu...' : 'Lưu cài đặt'}
        </button>
      </div>

      {msg && (
        <div
          className={`p-2.5 rounded-xl border text-[11px] flex items-center gap-2 ${
            msg.ok
              ? 'bg-[#a8eeb8]/12 border-[#a8eeb8]/35 text-[#d7ffe0]'
              : 'bg-[#e89a9a]/12 border-[#e89a9a]/35 text-[#ffd0d0]'
          }`}
        >
          {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Location */}
        <div className="glass-card p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-semibold text-white flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#ffe2a4]" /> Vị trí thời tiết
            </span>
            <button
              type="button"
              onClick={useBrowserGeo}
              className="text-[10px] text-[#b3e1ff] hover:underline cursor-pointer"
            >
              Dùng vị trí trình duyệt
            </button>
          </div>
          <input
            type="text"
            value={locName}
            onChange={(e) => setLocName(e.target.value)}
            placeholder="Tên khu vực"
            className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Vĩ độ (lat)"
              className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none tabular-nums"
            />
            <input
              type="number"
              step="any"
              value={lon}
              onChange={(e) => setLon(e.target.value)}
              placeholder="Kinh độ (lon)"
              className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11.5px] text-white outline-none tabular-nums"
            />
          </div>
        </div>

        {/* Secrets */}
        <div className="glass-card p-4 flex flex-col gap-2.5">
          <span className="text-[12.5px] font-semibold text-white flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-[#a8eeb8]" /> Liên kết &amp; API Key (.env)
          </span>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-[#a9bcc1]">
              Google Calendar iCal URL{' '}
              {config?.hasIcalUrl ? `(Đã lưu: ${config.maskedIcalUrl})` : '(Chưa đặt)'}
            </span>
            <input
              type="password"
              value={icalUrl}
              onChange={(e) => setIcalUrl(e.target.value)}
              placeholder="https://calendar.google.com/calendar/ical/.../basic.ics"
              className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-[#a9bcc1]">
              YouTube Data API Key (tuỳ chọn){' '}
              {config?.hasYoutubeApiKey ? `(Đã lưu: ${config.maskedYoutubeApiKey})` : '(Chưa đặt)'}
            </span>
            <input
              type="password"
              value={ytApiKey}
              onChange={(e) => setYtApiKey(e.target.value)}
              placeholder="AIza..."
              className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none"
            />
          </label>
        </div>

        {/* Hardware & Power */}
        <div className="glass-card p-4 flex flex-col gap-2.5">
          <span className="text-[12.5px] font-semibold text-white">Phần cứng &amp; Nút nguồn</span>

          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-[#a9bcc1]">
              LibreHardwareMonitor Web Server URL (tuỳ chọn, để đọc nhiệt độ CPU)
            </span>
            <input
              type="url"
              value={lhmUrl}
              onChange={(e) => setLhmUrl(e.target.value)}
              placeholder="http://127.0.0.1:8085/data.json"
              className="h-[32px] px-3 rounded-xl bg-white/8 border border-white/12 text-[11px] text-white outline-none"
            />
          </label>

          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer">
            <div>
              <div className="text-[11.5px] font-medium text-white">Bật nút Khóa / Ngủ / Tắt PC</div>
              <div className="text-[9.5px] text-[#a9bcc1]">Chỉ cho phép các lệnh cố định an toàn</div>
            </div>
            <input
              type="checkbox"
              checked={powerEnabled}
              onChange={(e) => setPowerEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#a8eeb8] cursor-pointer"
            />
          </label>

          {config?.hibernateEnabled && (
            <div className="p-2.5 rounded-xl bg-[#ffe2a4]/10 border border-[#ffe2a4]/25 text-[10px] text-[#ffe2a4] leading-snug">
              Lưu ý: Máy này đang bật <strong>Hibernate</strong> (`powercfg /a`). Nút <strong>Ngủ</strong> dùng `SetSuspendState 0,1,0` có thể đưa máy vào chế độ Ngủ đông (Hibernate) thay vì Sleep.
            </div>
          )}
        </div>

        {/* Shortcuts */}
        <div className="glass-card p-4 flex flex-col gap-2.5">
          <span className="text-[12.5px] font-semibold text-white">Hiển thị &amp; Provider</span>
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            className="glass-btn py-2.5 px-3 text-[11.5px] text-[#e3ecee] flex items-center justify-center gap-2 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" /> Mở bảng tùy chỉnh Home
          </button>
          <button
            type="button"
            onClick={() => setActivePage('usage')}
            className="glass-btn py-2.5 px-3 text-[11.5px] text-[#b3e1ff] cursor-pointer"
          >
            Quản lý AI Provider &amp; API Keys →
          </button>
          <div className="text-[10px] text-[#a9bcc1] mt-1">
            Server bind: <code className="text-white">{config?.bindAddress ?? '127.0.0.1'}</code> (chỉ máy cục bộ)
          </div>
        </div>
      </div>
    </form>
  );
};
