// Guarda tudo no aparelho (IndexedDB). "durability: strict" só confirma depois de
// gravar no disco: é o que protege o carrinho e a venda numa queda de energia.
export const modo = () => { try { return localStorage.getItem('pdv_modo'); } catch { return null; } };
let bd;
export function abrir() {
  return (bd ??= new Promise((ok, erro) => {
    const r = indexedDB.open(modo() === 'demo' ? 'tampinha-demo' : 'tampinha', 1);
    r.onupgradeneeded = () => {
      const b = r.result;
      b.createObjectStore('kv');
      for (const s of ['produtos', 'clientes', 'categorias', 'vendas']) b.createObjectStore(s, { keyPath: 'id' });
      b.createObjectStore('fotos');
      b.createObjectStore('fila', { keyPath: 'n', autoIncrement: true });
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  }));
}
const p = r => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
/** Várias gravações que valem juntas ou não valem. */
export async function transacao(lojas, f) {
  const t = (await abrir()).transaction(lojas, 'readwrite', { durability: 'strict' });
  const fim = new Promise((ok, erro) => { t.oncomplete = ok; t.onerror = t.onabort = () => erro(t.error || new Error('Falha ao gravar no aparelho.')); });
  const r = f(...lojas.map(l => t.objectStore(l)));
  await fim;
  return r;
}
export const ler = async (loja, k) => p((await abrir()).transaction(loja).objectStore(loja).get(k));
export const todos = async loja => p((await abrir()).transaction(loja).objectStore(loja).getAll());
export const kv = k => ler('kv', k);
export const guardar = (k, v) => transacao(['kv'], s => (v === undefined || v === null ? s.delete(k) : s.put(v, k)));
