import React, { useEffect, useState } from 'react';
import { Frame } from '@/layout/Frame';
import { Sidebar } from '@/layout/Sidebar';
import { LeftColumn } from '@/layout/LeftColumn';
import { SceneBar } from '@/layout/SceneBar';
import { AirPurifierCard } from '@/cards/AirPurifierCard';
import { FanLumiasCard } from '@/cards/FanLumiasCard';
import { LightsControlCard } from '@/cards/LightsControlCard';
import { PcStatusCard } from '@/cards/PcStatusCard';
import { AntigravityUsageCard } from '@/cards/AntigravityUsageCard';
import { ProvidersSummaryCard } from '@/cards/ProvidersSummaryCard';
import { UsagePopup } from '@/components/UsagePopup';
import { CustomizeModal } from '@/components/CustomizeModal';
import { NotificationsPopover } from '@/components/NotificationsPopover';
import { SearchModal } from '@/components/SearchModal';
import { CalendarPage } from '@/pages/CalendarPage';
import { UsagePage } from '@/pages/UsagePage';
import { PcPage } from '@/pages/PcPage';
import { NetworkPage } from '@/pages/NetworkPage';
import { ButtonsPage, RoomsPage, ScenesPage, TabletPage } from '@/pages/SecondaryPages';
import { SettingsPage } from '@/pages/SettingsPage';
import { useDashboardStore, type HomeCardId } from '@/store/dashboardStore';
import { startDashboardWs } from '@/lib/wsClient';
import { formatClockHHMM, formatVietnameseDate } from '@/lib/format';

const ScreensaverOverlay: React.FC = () => {
  const open = useDashboardStore((s) => s.screensaverOpen);
  const setOpen = useDashboardStore((s) => s.setScreensaverOpen);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  return (
    <div
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[100] bg-[#04070a] flex flex-col items-center justify-center cursor-pointer select-none"
    >
      <div className="text-[110px] font-extralight text-white tracking-tight tabular-nums leading-none">
        {formatClockHHMM(now)}
      </div>
      <div className="text-[18px] font-light text-[#a9bcc1] mt-3">
        {formatVietnameseDate(now)}
      </div>
      <div className="text-[11px] text-[#a9bcc1]/45 mt-10">Chạm bất kỳ đâu để quay lại</div>
    </div>
  );
};

export default function App() {
  const activePage = useDashboardStore((s) => s.activePage);
  const prefs = useDashboardStore((s) => s.prefs);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 900);

  useEffect(() => {
    const stopWs = startDashboardWs();
    const onResize = () => setIsMobile(window.innerWidth < 900);
    window.addEventListener('resize', onResize);
    return () => {
      stopWs();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const renderCard = (id: HomeCardId) => {
    if (prefs.hiddenCards.includes(id)) return null;
    switch (id) {
      case 'purifier':
        return prefs.swapUsageOnHome ? <AntigravityUsageCard /> : <AirPurifierCard />;
      case 'fan':
        return prefs.swapUsageOnHome ? <ProvidersSummaryCard /> : <FanLumiasCard />;
      case 'lights':
        return <LightsControlCard />;
      case 'pc':
        return <PcStatusCard />;
    }
  };

  const [topLeft, topRight, botLeft, botRight] = prefs.cardOrder;

  const renderMainContent = () => {
    if (activePage === 'home') {
      if (isMobile) {
        return (
          <div className="flex flex-col gap-3 pb-6">
            <LeftColumn />
            <SceneBar />
            {renderCard(topLeft)}
            {renderCard(topRight)}
            {renderCard(botLeft)}
            {renderCard(botRight)}
          </div>
        );
      }

      return (
        <div className="flex flex-col h-full w-full gap-[12px]">
          <SceneBar />
          <div className="flex-1 grid grid-cols-[308px_309px] gap-[15px] min-h-0">
            <div className="flex flex-col gap-[12px] min-h-0">
              {renderCard(topLeft)}
              {renderCard(botLeft)}
            </div>
            <div className="flex flex-col gap-[12px] min-h-0">
              {renderCard(topRight)}
              {renderCard(botRight)}
            </div>
          </div>
        </div>
      );
    }

    switch (activePage) {
      case 'pc':
        return <PcPage />;
      case 'usage':
        return <UsagePage />;
      case 'calendar':
        return <CalendarPage />;
      case 'rooms':
        return <RoomsPage />;
      case 'scenes':
        return <ScenesPage />;
      case 'network':
        return <NetworkPage />;
      case 'buttons':
        return <ButtonsPage />;
      case 'tablet':
        return <TabletPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <>
      <Frame>
        {isMobile ? (
          renderMainContent()
        ) : (
          <div className="w-full h-full relative">
            {/* Sidebar: x=32 inside screen (~42 bezel), w=66 */}
            <div className="absolute left-[24px] top-[62px] bottom-[18px] w-[66px]">
              <Sidebar />
            </div>

            {activePage === 'home' ? (
              <>
                {/* Left Column: x=122, w=191 */}
                <div className="absolute left-[118px] top-[34px] bottom-[28px] w-[198px]">
                  <LeftColumn />
                </div>

                {/* Main Right Stage: SceneBar + 2 columns (308 + 15 + 309 = 632) */}
                <div className="absolute left-[348px] top-[38px] w-[632px] h-[544px]">
                  {renderMainContent()}
                </div>
              </>
            ) : (
              /* Secondary Pages fill the full area to the right of the sidebar */
              <div className="absolute left-[112px] top-[24px] right-[26px] bottom-[34px] overflow-hidden">
                {renderMainContent()}
              </div>
            )}
          </div>
        )}
      </Frame>

      <UsagePopup />
      <CustomizeModal />
      <NotificationsPopover />
      <SearchModal />
      <ScreensaverOverlay />
    </>
  );
}
