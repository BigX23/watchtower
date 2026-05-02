import { create } from 'zustand';

export interface InMemoryWorkspace {
  id: string;
  name: string;
}

interface UiState {
  workspaces: InMemoryWorkspace[];
  activeWorkspaceId: string;
  shelfOpen: boolean;
  sidebarOpen: boolean;
  setActiveWorkspace: (id: string) => void;
  addWorkspace: (name: string) => void;
  toggleShelf: () => void;
  toggleSidebar: () => void;
}

const initial: InMemoryWorkspace[] = [
  { id: 'scratch', name: 'Scratch' },
  { id: 'prod-incident', name: 'prod-incident' },
];

export const useUiStore = create<UiState>((set) => ({
  workspaces: initial,
  activeWorkspaceId: 'scratch',
  shelfOpen: true,
  sidebarOpen: true,
  setActiveWorkspace: (id) => set({ activeWorkspaceId: id }),
  addWorkspace: (name) =>
    set((state) => ({
      workspaces: [...state.workspaces, { id: crypto.randomUUID(), name }],
    })),
  toggleShelf: () => set((state) => ({ shelfOpen: !state.shelfOpen })),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));
