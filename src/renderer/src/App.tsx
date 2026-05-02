import { useEffect, useState } from 'react';
import { TopBar } from './components/TopBar.js';
import { Sidebar } from './components/Sidebar.js';
import { MainArea } from './components/MainArea.js';
import { Shelf } from './components/Shelf.js';
import { StatusBar } from './components/StatusBar.js';
import type { AppInfo } from '@shared/ipc-contracts.js';

export function App(): JSX.Element {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);

  useEffect(() => {
    void window.opsdeck.appInfo().then(setAppInfo);
  }, []);

  return (
    <div
      data-testid="app-shell"
      className="flex h-full w-full flex-col bg-bg-base text-fg-base"
    >
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <MainArea />
        <Shelf />
      </div>
      <StatusBar appInfo={appInfo} />
    </div>
  );
}
