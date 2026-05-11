import { create } from 'zustand';
import type { SavedSystem } from '@shared/system.js';
import type { TerminalEvent } from '@shared/ipc-contracts.js';

export interface InMemoryWorkspace {
  id: string;
  name: string;
  tabIds: string[];
  activeTabId: string | null;
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface TerminalTab {
  id: string;
  kind: 'terminal' | 'local-terminal';
  // For SSH terminals: the saved-system id. For local terminals: null.
  systemId: string | null;
  // Tab title: system display name for SSH, "Local: <shell>" for local PTYs.
  systemName: string;
  // sessionId is null until the main process responds with one. After a closed
  // event we keep the tab but null the session so the user can reconnect.
  sessionId: string | null;
  state: ConnectionState;
  lastError: string | null;
}

export type Tab = TerminalTab;

interface UiState {
  workspaces: InMemoryWorkspace[];
  activeWorkspaceId: string;
  tabs: Record<string, Tab>;
  systems: SavedSystem[];

  shelfOpen: boolean;
  sidebarOpen: boolean;
  addSystemModalOpen: boolean;
  // When set, the modal renders in edit mode for this saved system.
  editSystemId: string | null;
  sshConfigImportOpen: boolean;

  setActiveWorkspace: (id: string) => void;
  addWorkspace: (name: string) => void;

  setSystems: (systems: SavedSystem[]) => void;

  openTab: (tab: Tab) => void;
  setActiveTab: (workspaceId: string, tabId: string) => void;
  removeTab: (workspaceId: string, tabId: string) => void;
  updateTabSession: (
    tabId: string,
    patch: Partial<Pick<TerminalTab, 'sessionId' | 'state' | 'lastError'>>,
  ) => void;
  applyTerminalEvent: (event: TerminalEvent) => void;

  toggleShelf: () => void;
  toggleSidebar: () => void;
  openAddSystem: () => void;
  openEditSystem: (id: string) => void;
  closeAddSystem: () => void;
  openSshConfigImport: () => void;
  closeSshConfigImport: () => void;
}

const SCRATCH_ID = 'scratch';
const initialWorkspaces: InMemoryWorkspace[] = [
  { id: SCRATCH_ID, name: 'Scratch', tabIds: [], activeTabId: null },
];

export const useUiStore = create<UiState>((set, get) => ({
  workspaces: initialWorkspaces,
  activeWorkspaceId: SCRATCH_ID,
  tabs: {},
  systems: [],

  shelfOpen: true,
  sidebarOpen: true,
  addSystemModalOpen: false,
  editSystemId: null,
  sshConfigImportOpen: false,

  setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),

  addWorkspace: (name) =>
    set((state) => ({
      workspaces: [
        ...state.workspaces,
        { id: crypto.randomUUID(), name, tabIds: [], activeTabId: null },
      ],
    })),

  setSystems: (systems) => set({ systems }),

  openTab: (tab) =>
    set((state) => {
      const wsId = state.activeWorkspaceId;
      const workspaces = state.workspaces.map((w) =>
        w.id === wsId
          ? { ...w, tabIds: [...w.tabIds, tab.id], activeTabId: tab.id }
          : w,
      );
      return { workspaces, tabs: { ...state.tabs, [tab.id]: tab } };
    }),

  setActiveTab: (workspaceId, tabId) =>
    set((state) => ({
      workspaces: state.workspaces.map((w) =>
        w.id === workspaceId ? { ...w, activeTabId: tabId } : w,
      ),
    })),

  removeTab: (workspaceId, tabId) =>
    set((state) => {
      const tabs = { ...state.tabs };
      delete tabs[tabId];
      const workspaces = state.workspaces.map((w) => {
        if (w.id !== workspaceId) return w;
        const tabIds = w.tabIds.filter((t) => t !== tabId);
        const activeTabId =
          w.activeTabId === tabId ? (tabIds[tabIds.length - 1] ?? null) : w.activeTabId;
        return { ...w, tabIds, activeTabId };
      });
      return { tabs, workspaces };
    }),

  updateTabSession: (tabId, patch) =>
    set((state) => {
      const tab = state.tabs[tabId];
      if (!tab) return {};
      return { tabs: { ...state.tabs, [tabId]: { ...tab, ...patch } } };
    }),

  applyTerminalEvent: (event) => {
    if (event.kind !== 'connection-state' && event.kind !== 'error') return;
    const tab = Object.values(get().tabs).find(
      (t) => t.kind === 'terminal' && t.sessionId === event.sessionId,
    );
    if (!tab) return;
    if (event.kind === 'connection-state') {
      get().updateTabSession(tab.id, { state: event.state });
    } else {
      get().updateTabSession(tab.id, { lastError: event.message });
    }
  },

  toggleShelf: () => set((s) => ({ shelfOpen: !s.shelfOpen })),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  openAddSystem: () => set({ addSystemModalOpen: true, editSystemId: null }),
  openEditSystem: (id) => set({ addSystemModalOpen: true, editSystemId: id }),
  closeAddSystem: () => set({ addSystemModalOpen: false, editSystemId: null }),
  openSshConfigImport: () => set({ sshConfigImportOpen: true }),
  closeSshConfigImport: () => set({ sshConfigImportOpen: false }),
}));

export function useActiveWorkspace(): InMemoryWorkspace {
  return useUiStore((s) => {
    const found = s.workspaces.find((w) => w.id === s.activeWorkspaceId);
    return found ?? s.workspaces[0];
  });
}
