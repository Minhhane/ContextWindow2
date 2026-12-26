import type { DemoDevicesState, SceneId } from '../../shared/types.js';

export interface DeviceAdapter {
  getState(): Promise<DemoDevicesState>;
  setState(patch: Partial<DemoDevicesState>): Promise<DemoDevicesState>;
  applyScene(sceneId: SceneId): Promise<{ state: DemoDevicesState; effect?: 'expand_youtube' | 'collapse_youtube' }>;
}

const INITIAL_DEMO_STATE: DemoDevicesState = {
  activeScene: 'work',
  airPurifier: {
    on: true,
    pm25: 29,
    tempC: 29.2,
    humidityPct: 41,
    filterPct: 99,
    mode: 'auto',
  },
  fan: {
    on: true,
    speed: 3,
    mode: 'natural',
    oscillate: false,
    led: true,
  },
  lights: {
    center: false,
    kitchen: true,
    cabinet: true,
  },
  deskLampPct: 100,
  screenLedPct: 55,
  ac: {
    on: false,
    timerMinutes: null,
    tempC: 25,
  },
};

export class MockAdapter implements DeviceAdapter {
  private state: DemoDevicesState = structuredClone(INITIAL_DEMO_STATE);

  async getState(): Promise<DemoDevicesState> {
    return structuredClone(this.state);
  }

  async setState(patch: Partial<DemoDevicesState>): Promise<DemoDevicesState> {
    if (patch.airPurifier) {
      this.state.airPurifier = { ...this.state.airPurifier, ...patch.airPurifier };
    }
    if (patch.fan) {
      const nextSpeed = Math.min(8, Math.max(1, Math.round(patch.fan.speed ?? this.state.fan.speed)));
      this.state.fan = { ...this.state.fan, ...patch.fan, speed: nextSpeed };
    }
    if (patch.lights) {
      this.state.lights = { ...this.state.lights, ...patch.lights };
    }
    if (typeof patch.deskLampPct === 'number') {
      this.state.deskLampPct = Math.min(100, Math.max(0, Math.round(patch.deskLampPct)));
    }
    if (typeof patch.screenLedPct === 'number') {
      this.state.screenLedPct = Math.min(100, Math.max(0, Math.round(patch.screenLedPct)));
    }
    if (patch.ac) {
      this.state.ac = { ...this.state.ac, ...patch.ac };
    }
    this.state.activeScene = null;
    return structuredClone(this.state);
  }

  async applyScene(
    sceneId: SceneId
  ): Promise<{ state: DemoDevicesState; effect?: 'expand_youtube' | 'collapse_youtube' }> {
    let effect: 'expand_youtube' | 'collapse_youtube' | undefined;

    switch (sceneId) {
      case 'work':
        this.state.lights = { center: false, kitchen: true, cabinet: true };
        this.state.deskLampPct = 100;
        this.state.screenLedPct = 55;
        this.state.airPurifier = { ...this.state.airPurifier, on: true, mode: 'auto' };
        this.state.fan = { ...this.state.fan, on: true, speed: 4, mode: 'normal' };
        this.state.activeScene = 'work';
        break;
      case 'game':
        this.state.lights = { center: false, kitchen: false, cabinet: true };
        this.state.deskLampPct = 35;
        this.state.screenLedPct = 95;
        this.state.airPurifier = { ...this.state.airPurifier, on: true, mode: 'manual' };
        this.state.fan = { ...this.state.fan, on: true, speed: 5, mode: 'normal' };
        this.state.activeScene = 'game';
        break;
      case 'movie':
        this.state.lights = { center: false, kitchen: false, cabinet: false };
        this.state.deskLampPct = 15;
        this.state.screenLedPct = 40;
        this.state.airPurifier = { ...this.state.airPurifier, on: true, mode: 'sleep' };
        this.state.fan = { ...this.state.fan, on: true, speed: 2, mode: 'sleep' };
        this.state.activeScene = 'movie';
        effect = 'expand_youtube';
        break;
      case 'sleep':
        this.state.lights = { center: false, kitchen: false, cabinet: false };
        this.state.deskLampPct = 0;
        this.state.screenLedPct = 0;
        this.state.airPurifier = { ...this.state.airPurifier, on: true, mode: 'sleep' };
        this.state.fan = { ...this.state.fan, on: true, speed: 2, mode: 'sleep', led: false };
        this.state.ac = { ...this.state.ac, on: true, timerMinutes: 120 };
        this.state.activeScene = 'sleep';
        effect = 'collapse_youtube';
        break;
      case 'away':
        this.state.lights = { center: false, kitchen: false, cabinet: false };
        this.state.deskLampPct = 0;
        this.state.screenLedPct = 0;
        this.state.fan = { ...this.state.fan, on: false };
        this.state.ac = { ...this.state.ac, on: false, timerMinutes: null };
        this.state.airPurifier = { ...this.state.airPurifier, on: true, mode: 'auto' };
        this.state.activeScene = 'away';
        effect = 'collapse_youtube';
        break;
      case 'lights_off':
        this.state.lights = { center: false, kitchen: false, cabinet: false };
        this.state.deskLampPct = 0;
        this.state.screenLedPct = 0;
        this.state.activeScene = null;
        break;
    }

    return { state: structuredClone(this.state), effect };
  }
}

/**
 * Placeholder adapter for future Home Assistant REST/WebSocket integration.
 * Replace MockAdapter with HomeAssistantAdapter once HA URL & long-lived token are configured.
 */
export class HomeAssistantAdapter implements DeviceAdapter {
  constructor(private readonly baseUrl: string, private readonly token: string) {
    void this.baseUrl;
    void this.token;
  }

  async getState(): Promise<DemoDevicesState> {
    throw new Error('HomeAssistantAdapter chưa được kích hoạt');
  }
  async setState(_patch: Partial<DemoDevicesState>): Promise<DemoDevicesState> {
    throw new Error('HomeAssistantAdapter chưa được kích hoạt');
  }
  async applyScene(_sceneId: SceneId): Promise<{ state: DemoDevicesState }> {
    throw new Error('HomeAssistantAdapter chưa được kích hoạt');
  }
}

export const deviceAdapter: DeviceAdapter = new MockAdapter();
