import { isAndroidNative, UnityAppLock } from "./android-app-lock";

// IndexedDB structured-clones non-exportable WebCrypto keys. Native private
// keys never cross the bridge. The matching cookie is HttpOnly on both.
function browserKey(value?: CryptoKey | null): Promise<CryptoKey | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("unity-member", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("keys");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("keys", value === undefined ? "readonly" : "readwrite");
      const keys = tx.objectStore("keys");
      const request =
        value === undefined ? keys.get("device") : value ? keys.put(value, "device") : keys.delete("device");
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

const base64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

export async function prepareDevice() {
  if (isAndroidNative()) {
    const { deviceKey } = await UnityAppLock.prepareDevice();
    return { deviceKey, activate: (userId: string) => UnityAppLock.setActiveAccount({ userId }) };
  }
  if (!crypto.subtle) throw new Error("Please open the secure HTTPS portal.");
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  return {
    deviceKey: base64(await crypto.subtle.exportKey("spki", pair.publicKey)),
    activate: async (_userId: string) => {
      await browserKey(pair.privateKey);
      return undefined;
    },
  };
}

export async function deviceProof(challenge: string, attempt: string) {
  const message = "unity-member:" + challenge + ":" + attempt;
  if (isAndroidNative()) {
    const { signature } = await UnityAppLock.signChallenge({ message });
    return { signature, encoding: "der" };
  }
  const key = await browserKey();
  if (!key) return null;
  const bytes = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(message),
  );
  return { signature: base64(bytes), encoding: "ieee-p1363" };
}

export async function forgetDevice() {
  if (isAndroidNative()) await UnityAppLock.clearOnLogout();
  else await browserKey(null);
}
