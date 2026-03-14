import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// Memory storage fallback for SSR/build contexts
const memoryStorage: Record<string, string> = {};

// SecureStore has a 2048-byte limit per key — split large values into chunks
const CHUNK_SIZE = 1900; // stay safely under 2048

async function secureGet(key: string): Promise<string | null> {
  // Try direct key first (small values stored before chunking was added)
  const direct = await SecureStore.getItemAsync(key);
  if (direct !== null) return direct;

  // Try chunked storage
  const countStr = await SecureStore.getItemAsync(`${key}__n`);
  if (!countStr) return null;
  const count = parseInt(countStr, 10);
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const chunk = await SecureStore.getItemAsync(`${key}__${i}`);
    if (chunk === null) return null;
    parts.push(chunk);
  }
  return parts.join("");
}

async function secureSet(key: string, value: string): Promise<void> {
  if (value.length <= CHUNK_SIZE) {
    // Remove stale chunks if any
    await secureClearChunks(key);
    await SecureStore.setItemAsync(key, value);
    return;
  }
  // Remove the direct key if it exists
  await SecureStore.deleteItemAsync(key).catch(() => {});
  // Write chunks
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }
  await SecureStore.setItemAsync(`${key}__n`, String(chunks.length));
  for (let i = 0; i < chunks.length; i++) {
    await SecureStore.setItemAsync(`${key}__${i}`, chunks[i]);
  }
}

async function secureClearChunks(key: string): Promise<void> {
  const countStr = await SecureStore.getItemAsync(`${key}__n`).catch(() => null);
  if (!countStr) return;
  const count = parseInt(countStr, 10);
  for (let i = 0; i < count; i++) {
    await SecureStore.deleteItemAsync(`${key}__${i}`).catch(() => {});
  }
  await SecureStore.deleteItemAsync(`${key}__n`).catch(() => {});
}

async function secureDelete(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key).catch(() => {});
  await secureClearChunks(key);
}

// Storage adapter
const ExpoSecureStoreAdapter = {
  getItem: (key: string): Promise<string | null> => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        return Promise.resolve(window.localStorage.getItem(key));
      }
      return Promise.resolve(memoryStorage[key] ?? null);
    }
    return secureGet(key);
  },
  setItem: (key: string, value: string): Promise<void> => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(key, value);
        return Promise.resolve();
      }
      memoryStorage[key] = value;
      return Promise.resolve();
    }
    return secureSet(key, value);
  },
  removeItem: (key: string): Promise<void> => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.removeItem(key);
        return Promise.resolve();
      }
      delete memoryStorage[key];
      return Promise.resolve();
    }
    return secureDelete(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
  },
});
