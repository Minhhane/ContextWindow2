import React from 'react';
import { AlertCircle, RefreshCw, Settings } from 'lucide-react';
import type { TopicStatus } from '@shared/types';
import { formatRelativeMinutes } from '@/lib/format';
import { useDashboardStore } from '@/store/dashboardStore';

interface CardShellProps {
  children: React.ReactNode;
  className?: string;
  status?: TopicStatus;
  updatedAt?: string;
  error?: string;
  isDemo?: boolean;
  onRetry?: () => void;
  unconfiguredMessage?: string;
}

export const CardShell: React.FC<CardShellProps> = ({
  children,
  className = '',
  status = 'ok',
  updatedAt,
  error,
  isDemo = false,
  onRetry,
  unconfiguredMessage,
}) => {
  const setActivePage = useDashboardStore((s) => s.setActivePage);

  return (
    <div className={`glass-card relative overflow-hidden ${className}`}>
      {isDemo && (
        <span
          title="Dữ liệu mô phỏng (chưa kết nối thiết bị thật)"
          className="pointer-events-none absolute top-[6px] right-[52px] z-10 px-1.5 py-[1px] rounded-full text-[8px] font-semibold tracking-wide uppercase bg-white/10 border border-white/12 text-[#a9bcc1]"
        >
          Demo
        </span>
      )}

      {status === 'loading' ? (
        <div className="p-4 flex flex-col gap-3 h-full justify-center">
          <div className="skeleton h-4 w-1/2" />
          <div className="skeleton h-12 w-full" />
          <div className="skeleton h-3 w-3/4" />
        </div>
      ) : status === 'unconfigured' ? (
        <div className="p-4 flex flex-col items-center justify-center gap-2 text-center h-full">
          <Settings className="w-5 h-5 text-[#a9bcc1]" strokeWidth={1.6} />
          <p className="text-[11px] text-[#a9bcc1] leading-snug">
            {unconfiguredMessage || 'Chưa cấu hình nguồn dữ liệu.'}
          </p>
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            className="glass-btn px-3 py-1.5 text-[11px] text-[#f2f6f7] cursor-pointer"
          >
            Mở Settings
          </button>
        </div>
      ) : status === 'error' && !children ? (
        <div className="p-4 flex flex-col items-center justify-center gap-2 text-center h-full">
          <AlertCircle className="w-5 h-5 text-[#e89a9a]" strokeWidth={1.6} />
          <p className="text-[11px] text-[#e89a9a] leading-snug">{error || 'Không lấy được dữ liệu'}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="glass-btn px-3 py-1 text-[10px] text-[#f2f6f7] flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Thử lại
            </button>
          )}
        </div>
      ) : (
        <>
          {children}
          {status === 'stale' && updatedAt && (
            <div className="pointer-events-none absolute bottom-1.5 right-2.5 text-[9px] text-[#ffe2a4]/85 bg-black/30 px-1.5 py-0.5 rounded-full">
              cập nhật {formatRelativeMinutes(updatedAt)}
            </div>
          )}
          {status === 'error' && error && (
            <div className="absolute bottom-1.5 right-2.5 flex items-center gap-1 text-[9px] text-[#e89a9a] bg-black/45 border border-[#e89a9a]/30 px-1.5 py-0.5 rounded-full">
              <span className="truncate max-w-[140px]" title={error}>
                {error}
              </span>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="hover:text-white cursor-pointer"
                  title="Thử lại"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
