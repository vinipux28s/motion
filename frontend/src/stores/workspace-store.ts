import { create } from 'zustand';
import type { Workspace } from '../types';
import * as bridge from '../lib/tauri-bridge';

interface WorkspaceState {
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  isLoading: boolean;

  // Actions
  loadWorkspaces: () => Promise<void>;
  createWorkspace: (name: string) => Promise<Workspace>;
  setActiveWorkspace: (id: string) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  workspaces: [],
  activeWorkspaceId: null,
  isLoading: false,

  loadWorkspaces: async () => {
    set({ isLoading: true });
    try {
      const workspaces = await bridge.getWorkspaces();
      set({ workspaces, isLoading: false });

      // Auto-select first workspace if none is active
      if (!get().activeWorkspaceId && workspaces.length > 0) {
        set({ activeWorkspaceId: workspaces[0].id });
      }
    } catch (err) {
      console.error('Failed to load workspaces:', err);
      set({ isLoading: false });
    }
  },

  createWorkspace: async (name: string) => {
    const workspace = await bridge.createWorkspace(name);
    set((state) => ({
      workspaces: [workspace, ...state.workspaces],
      activeWorkspaceId: workspace.id,
    }));
    return workspace;
  },

  setActiveWorkspace: (id: string) => {
    set({ activeWorkspaceId: id });
  },
}));
