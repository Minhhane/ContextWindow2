import React from 'react';
import {
  Briefcase,
  Gamepad2,
  Film,
  Moon,
  DoorOpen,
  LightbulbOff,
} from 'lucide-react';
import type { SceneId } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';
import { apiRequest } from '@/lib/api';

const SCENES: Array<{
  id: SceneId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'work', label: 'Làm việc', icon: Briefcase },
  { id: 'game', label: 'Chơi game', icon: Gamepad2 },
  { id: 'movie', label: 'Xem phim', icon: Film },
  { id: 'sleep', label: 'Đi ngủ', icon: Moon },
  { id: 'away', label: 'Ra ngoài', icon: DoorOpen },
  { id: 'lights_off', label: 'Tắt', icon: LightbulbOff },
];

export const SceneBar: React.FC = () => {
  const devices = useDashboardStore((s) => s.topics.devices.data);
  const setYtExpanded = useDashboardStore((s) => s.setYtExpanded);
  const activeScene = devices?.activeScene ?? null;

  const lightsOnCount = devices
    ? (devices.lights.center ? 1 : 0) +
      (devices.lights.kitchen ? 1 : 0) +
      (devices.lights.cabinet ? 1 : 0) +
      (devices.deskLampPct > 0 ? 1 : 0) +
      (devices.screenLedPct > 0 ? 1 : 0)
    : 0;

  const triggerScene = async (sceneId: SceneId) => {
    try {
      await apiRequest('/api/devices/scene', {
        method: 'POST',
        auth: true,
        body: JSON.stringify({ sceneId }),
      });
      if (sceneId === 'movie') {
        setYtExpanded(true);
      }
    } catch {
      // Fallback UI feedback handled by WS / card state
    }
  };

  return (
    <div className="flex items-center justify-between gap-[7px] w-full flex-wrap sm:flex-nowrap">
      {SCENES.map(({ id, label, icon: Icon }) => {
        const isActive = activeScene === id && id !== 'lights_off';
        const displayLabel = id === 'lights_off' ? `Tắt (${lightsOnCount})` : label;
        return (
          <button
            key={id}
            type="button"
            onClick={() => triggerScene(id)}
            className={`glass-pill h-[36px] shrink-0 rounded-full px-[12px] flex items-center justify-center gap-1.5 text-[10.5px] font-medium whitespace-nowrap cursor-pointer ${
              isActive
                ? 'glass-pill-active text-white'
                : 'text-[#e3ecee] hover:text-white'
            }`}
          >
            <Icon className="w-[13px] h-[13px] shrink-0 text-[#c7d8dc]" strokeWidth={1.75} />
            <span className="tabular-nums">{displayLabel}</span>
          </button>
        );
      })}
    </div>
  );
};
