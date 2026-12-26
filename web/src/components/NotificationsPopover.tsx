import React from 'react';
import { X, Bell, CheckCheck, AlertTriangle, Calendar, Info } from 'lucide-react';
import { useDashboardStore } from '@/store/dashboardStore';
import { formatRelativeMinutes } from '@/lib/format';

export const NotificationsPopover: React.FC = () => {
  const open = useDashboardStore((s) => s.notificationsOpen);
  const setOpen = useDashboardStore((s) => s.setNotificationsOpen);
  const alerts = useDashboardStore((s) => s.alerts);
  const readAlertIds = useDashboardStore((s) => s.prefs.readAlertIds);
  const markAllAlertsRead = useDashboardStore((s) => s.markAllAlertsRead);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[380px] max-w-full max-h-[82vh] flex flex-col rounded-[22px] border border-white/15 p-4 shadow-2xl"
        style={{
          background: 'linear-gradient(160deg, rgba(19, 39, 49, 0.97) 0%, rgba(11, 21, 28, 0.98) 100%)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#b3e1ff]" />
            <span className="text-[13.5px] font-semibold text-white">Thông báo</span>
          </div>
          <div className="flex items-center gap-1.5">
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={markAllAlertsRead}
                className="glass-btn px-2 py-1 text-[10px] text-[#a8eeb8] flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" /> Đọc hết
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-[#a9bcc1] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto thin-scroll flex flex-col gap-2">
          {alerts.length === 0 ? (
            <div className="py-10 text-center text-[11.5px] text-[#a9bcc1]">
              Chưa có thông báo mới.
            </div>
          ) : (
            alerts.map((a) => {
              const unread = !a.read && !readAlertIds.includes(a.id);
              return (
                <div
                  key={a.id}
                  className={`p-3 rounded-xl border ${
                    unread
                      ? 'bg-white/10 border-[#b3e1ff]/35'
                      : 'bg-white/4 border-white/8 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {a.kind === 'usage' ? (
                      <AlertTriangle
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          a.severity === 'danger' ? 'text-[#e89a9a]' : 'text-[#ffe2a4]'
                        }`}
                      />
                    ) : a.kind === 'calendar' ? (
                      <Calendar className="w-4 h-4 mt-0.5 shrink-0 text-[#a8eeb8]" />
                    ) : (
                      <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#b3e1ff]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11.5px] font-semibold text-white">{a.title}</div>
                      <div className="text-[10.5px] text-[#c5d6da] mt-0.5">{a.body}</div>
                      <div className="text-[9.5px] text-[#a9bcc1] mt-1">
                        {formatRelativeMinutes(a.createdAt)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
