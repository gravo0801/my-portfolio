export const dailyReturn = (end, delta) => end > delta ? 100 * delta / (end - delta) : 0;
export const generalSale = t => t.type === "sell" && (!t.portfolio || t.portfolio === "p1") && !t.taxAccount && !["ISA","GOLD","CRYPTO"].includes(t.market);
export const accountPrefix = path => "portfolio:" + encodeURIComponent(path) + ":";
export const needsLedger = (sale, lots) => sale.taxBasisSource !== "override" &&
  (lots.length > 0 || sale.taxBasisSource?.includes("fifo") || sale.taxRealizedLots?.some(l => l.source === "fifo"));

// Compare the full server representation, including record IDs. Never merge stale arrays.
export function fingerprint(value) {
  return JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
}
export async function guardedWrite(ref, baseline, next) {
  const result = await ref.transaction(current =>
    fingerprint(current) === baseline ? next : undefined, undefined, false);
  if (!result.committed) throw new Error("conflict");
  return result.snapshot.val();
}

// Keep a single, read-back-verified pre-upgrade copy per account on this device.
// Do not include the sync secret or change the server schema.
export async function preserveOriginal(path, original) {
  if (!original) return;
  const key = accountPrefix(path) + "before-20261223";
  const db = await new Promise((resolve,reject) => {
    const req = indexedDB.open("portfolio-recovery-v1",1);
    req.onupgradeneeded = () => req.result.createObjectStore("originals");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("backup blocked"));
  });
  try {
    let expected;
    await new Promise((resolve,reject) => {
      const tx = db.transaction("originals","readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
      const store = tx.objectStore("originals");
      const read = store.get(key);
      read.onsuccess = () => {
        expected = read.result ?? {savedAt:Date.now(), original};
        if (!read.result) store.add(expected,key);
      };
    });
    const actual = await new Promise((resolve,reject) => {
      const req = db.transaction("originals").objectStore("originals").get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!actual?.original || fingerprint(actual) !== fingerprint(expected)) throw new Error("backup verification failed");
  } finally { db.close(); }
}
