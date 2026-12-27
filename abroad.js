// Files kept on this device for the Master's abroad planner: attached documents (Word, Excel, PDF…)
// and the long reading parts of an imported plan (chapters and sources). They live in IndexedDB,
// not in the main planner save, so the planner and its backups stay small.
(function (root) {
  "use strict";
  const DB = "lifePlannerFiles";
  let dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      if (!root.indexedDB) return rej(new Error("no IndexedDB"));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("files", { keyPath: "id" }); r.result.createObjectStore("big"); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const tx = (store, mode, fn) => db().then((d) => new Promise((res, rej) => { const t = d.transaction(store, mode); const out = fn(t.objectStore(store)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error); }));
  const id = () => "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function b64ToBlob(b64, type) {
    const bin = atob(b64), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: type || "application/octet-stream" });
  }
  // tag: which plan the file belongs to ("abroad")
  const add = (tag, name, blob, type) => { const rec = { id: id(), tag, name, type: type || blob.type || "", size: blob.size, t: Date.now(), blob }; return tx("files", "readwrite", (s) => s.put(rec)).then(() => rec); };
  const list = (tag) => tx("files", "readonly", (s) => s.getAll()).then((all) => (all || []).filter((f) => f.tag === tag).sort((a, b) => a.t - b.t).map(({ blob, ...m }) => m));
  const get = (fid) => tx("files", "readonly", (s) => s.get(fid));
  const del = (fid) => tx("files", "readwrite", (s) => s.delete(fid));
  const delTag = (tag) => list(tag).then((fs) => Promise.all(fs.map((f) => del(f.id))));
  const putBig = (key, val) => tx("big", "readwrite", (s) => s.put(val, key));
  const getBig = (key) => tx("big", "readonly", (s) => s.get(key));
  const delBig = (key) => tx("big", "readwrite", (s) => s.delete(key));
  function open(fid) {
    return get(fid).then((f) => {
      if (!f) throw new Error("gone");
      const url = URL.createObjectURL(f.blob), a = document.createElement("a");
      a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return f;
    });
  }
  root.LPFiles = { add, list, get, del, delTag, putBig, getBig, delBig, open, b64ToBlob };
})(typeof window !== "undefined" ? window : globalThis);
