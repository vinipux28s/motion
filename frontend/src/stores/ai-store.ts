/**
 * AI Settings Store — persists Groq API key and model preference
 */
import { create } from "zustand";

interface AiState {
  apiKey: string;
  model: string;
  setApiKey: (key: string) => void;
  setModel: (model: string) => void;
}

const STORAGE_KEY = "motion-ai";

function loadState(): { apiKey: string; model: string } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        apiKey: parsed.apiKey || "",
        model: parsed.model || "llama-3.3-70b-versatile",
      };
    }
  } catch {
    // ignore
  }
  return { apiKey: "", model: "llama-3.3-70b-versatile" };
}

function persist(state: { apiKey: string; model: string }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export const useAiStore = create<AiState>((set) => ({
  ...loadState(),
  setApiKey: (apiKey) =>
    set((s) => {
      const next = { ...s, apiKey };
      persist(next);
      return next;
    }),
  setModel: (model) =>
    set((s) => {
      const next = { ...s, model };
      persist(next);
      return next;
    }),
}));
