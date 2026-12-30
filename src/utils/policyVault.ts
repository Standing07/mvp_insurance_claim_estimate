import type { PublicProgram, UploadedDoc } from '../../shared/types';

export interface PolicyVaultData {
  policyText: string;
  policyFiles: UploadedDoc[];
  publicPrograms: PublicProgram[];
  updatedAt: string;
}

const DB_NAME = 'claim_estimate_tw_vault';
const DB_VERSION = 1;
const STORE_NAME = 'vault';
const VAULT_KEY = 'default';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadPolicyVault(): Promise<PolicyVaultData | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(VAULT_KEY);
      req.onsuccess = () => {
        const val = req.result as PolicyVaultData | undefined;
        resolve(val ?? null);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read vault'));
    });
  } catch {
    return null;
  }
}

export async function savePolicyVault(data: Omit<PolicyVaultData, 'updatedAt'>): Promise<boolean> {
  try {
    const db = await openDb();
    const record: PolicyVaultData = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record, VAULT_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error ?? new Error('Failed to save vault'));
    });
  } catch {
    return false;
  }
}

export async function clearPolicyVault(): Promise<boolean> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(VAULT_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error ?? new Error('Failed to clear vault'));
    });
  } catch {
    return false;
  }
}
