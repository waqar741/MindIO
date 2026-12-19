import type { Config } from "../shared/types";
import { keyId } from "./registry";
const enc = new TextEncoder();
type Vault = { salt: number[]; iv: number[]; data: number[] };
async function derive(pass: string, salt: number[]) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: new Uint8Array(salt),
    },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(
  id: string,
  secret: string,
  pass: string,
): Promise<Vault> {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16))),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(id) },
    await derive(pass, salt),
    enc.encode(secret),
  );
  return { salt, iv: Array.from(iv), data: Array.from(new Uint8Array(data)) };
}
export async function open(id: string, v: Vault, pass: string) {
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: new Uint8Array(v.iv),
        additionalData: enc.encode(id),
      },
      await derive(pass, v.salt),
      new Uint8Array(v.data),
    ),
  );
}
export async function storeKey(c: Config, key: string, pass: string) {
  const id = keyId(c);
  if (key) {
    if (pass && pass.length < 10)
      throw Error("Use a passphrase of at least 10 characters.");
    await chrome.storage.local.set({
      [id]: pass ? await seal(id, key, pass) : key,
    });
    await chrome.storage.session.remove(id);
    if (pass) await chrome.storage.session.set({ [id]: key });
  } else if (pass) {
    const data = (await chrome.storage.local.get(id))[id];
    if (!data || typeof data === "string")
      throw Error("No encrypted key found.");
    try {
      await chrome.storage.session.set({
        [id]: await open(id, data as Vault, pass),
      });
    } catch {
      throw Error("Could not unlock this key.");
    }
  }
}
export async function getKey(c: Config) {
  const id = keyId(c),
    v = (await chrome.storage.local.get(id))[id];
  if (!v) return "";
  if (typeof v === "string") return v;
  const key = (await chrome.storage.session.get(id))[id];
  if (typeof key !== "string") throw Error("Unlock the saved key in settings.");
  return key;
}
