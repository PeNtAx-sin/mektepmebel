"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { AdminCategory, AdminImage, AdminProduct } from "@/lib/admin-products";
import ProductEditor from "./ProductEditor";

// Вкладка «Товары»: цены и наличие прямо в списке, правка и добавление — в ProductEditor.
// Пишет в Sanity через /admin/products — те же товары, что в Studio.

type Catalog = { products: AdminProduct[]; categories: AdminCategory[] };
export type ProductAction = "create" | "update" | "hide" | "show" | "delete";

// адрес от origin — см. пояснение в OfferBuilder.tsx
const api = (path: string) => new URL(path, window.location.origin).toString();

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Ошибка сервера (${res.status})`);
  return data as T;
}

export async function uploadPhoto(file: Blob): Promise<AdminImage> {
  const form = new FormData();
  form.append("file", file, "photo.jpg");
  return readJson(await fetch(api("/admin/products/image"), { method: "POST", body: form }));
}

const fmt = (n: number | null) => (n != null ? `${n.toLocaleString("ru-RU")} ₸` : "По запросу");
const digits = (s: string) => s.replace(/\D/g, "").slice(0, 9);

/** Цена, которую видит покупатель: с НДС, а если она пустая — без НДС */
const priceField = (p: AdminProduct) => (p.price != null ? "price" : "priceVat");

function PriceEditor({ product, busy, onSave }: { product: AdminProduct; busy: boolean; onSave: (fields: object) => void }) {
  const field = priceField(product);
  const current = product[field];
  const [value, setValue] = useState(current != null ? String(current) : "");

  const next = value === "" ? null : Number(value);
  const changed = next !== current;
  const suspicious = changed && current != null && next != null && (next > current * 1.5 || next < current / 1.5);

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (changed && !busy) onSave({ [field]: next });
      }}
    >
      <div className="relative">
        <input
          type="text"
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(digits(e.target.value))}
          placeholder="По запросу"
          aria-label={`Цена: ${product.title}`}
          className={`w-full pl-3 pr-20 py-2.5 text-base font-bold text-slate-900 bg-white border rounded-xl outline-none transition focus:ring-4 focus:ring-school-blue/10 ${
            changed ? "border-school-blue" : "border-slate-200 focus:border-school-blue"
          }`}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none">
          ₸ {field === "price" ? "с НДС" : "без НДС"}
        </span>
      </div>
      {changed && (
        <div className="space-y-2">
          <p className="text-xs text-slate-600">
            {fmt(current)} → <b className="text-slate-900">{fmt(next)}</b>
          </p>
          {suspicious && (
            <p className="text-xs font-semibold text-amber-700">Цена меняется больше чем в 1,5 раза. Проверьте нули.</p>
          )}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="flex-1 min-h-11 bg-school-blue text-white rounded-xl text-sm font-bold disabled:opacity-50">
              {busy ? "Сохраняю…" : "Сохранить"}
            </button>
            <button type="button" onClick={() => setValue(current != null ? String(current) : "")} disabled={busy} className="min-h-11 px-4 bg-slate-100 text-slate-600 rounded-xl text-sm font-semibold">
              Отмена
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

export default function ProductManager() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<AdminProduct | "new" | null>(null);

  useEffect(() => {
    fetch(api("/admin/products"), { cache: "no-store" })
      .then((r) => readJson<Catalog>(r))
      .then(setCatalog)
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  // «Сохранено» само исчезает, ошибка остаётся до следующего действия
  useEffect(() => {
    if (!message?.ok) return;
    const timer = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const reload = async () => {
    setMessage(null);
    try {
      setCatalog(await readJson<Catalog>(await fetch(api("/admin/products"), { cache: "no-store" })));
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Не удалось загрузить товары");
    }
  };

  /** Отправляет изменение; сервер отвечает свежим списком товаров */
  const send = async (action: ProductAction, product: AdminProduct | null, fields?: object) => {
    setBusyId(product?.id ?? "new");
    setMessage(null);
    try {
      const res = await fetch(api("/admin/products"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, id: product?.id, rev: product?.rev, fields }),
      });
      setCatalog(await readJson<Catalog>(res));
      window.dispatchEvent(new CustomEvent("catalog-changed")); // конструктор КП обновит цены
    } finally {
      setBusyId(null);
    }
  };

  const quickSave = async (product: AdminProduct, fields: object) => {
    try {
      await send("update", product, fields);
      setMessage({ ok: true, text: `Сохранено: ${product.title}` });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "Не удалось сохранить" });
    }
  };

  const categoryTitle = new Map((catalog?.categories ?? []).map((c) => [c.id, c.title]));
  const query = search.trim().toLowerCase();
  const shown = (catalog?.products ?? []).filter(
    (p) =>
      (!query || p.title.toLowerCase().includes(query)) &&
      (!category || (category === "hidden" ? p.hidden : p.categoryId === category)),
  );
  const hiddenCount = (catalog?.products ?? []).filter((p) => p.hidden).length;

  if (loadError) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 space-y-3">
        <p className="text-sm text-rose-700">{loadError}</p>
        <button type="button" onClick={reload} className="min-h-11 px-5 bg-white border border-rose-200 text-rose-700 rounded-xl text-sm font-semibold">
          Повторить
        </button>
      </div>
    );
  }
  if (!catalog) return <p className="text-sm text-slate-500">Загружаю товары…</p>;

  return (
    <div className="space-y-5">
      <section className="bg-white p-4 md:p-5 rounded-3xl shadow-sm border border-slate-200/70 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Найти товар"
          aria-label="Найти товар"
          className="min-w-0 px-4 py-3 text-base bg-white border border-slate-200 rounded-xl outline-none focus:border-school-blue"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Категория"
          className="min-w-0 px-4 py-3 text-base bg-white border border-slate-200 rounded-xl outline-none focus:border-school-blue"
        >
          <option value="">Все категории</option>
          {catalog.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.parentTitle ? `— ${c.title}` : c.title}
            </option>
          ))}
          {hiddenCount > 0 && <option value="hidden">Скрытые ({hiddenCount})</option>}
        </select>
        <button type="button" onClick={() => setEditing("new")} className="min-h-12 px-5 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-sm font-bold transition">
          <i className="fa-solid fa-plus mr-2" />
          Добавить товар
        </button>
      </section>

      {message && (
        <p role="status" className={`fixed z-50 left-4 right-4 bottom-24 lg:left-auto lg:right-8 lg:bottom-8 lg:max-w-md shadow-xl text-sm font-semibold rounded-2xl px-4 py-3 border ${message.ok ? "text-brand-800 bg-brand-50 border-brand-100" : "text-rose-700 bg-rose-50 border-rose-200"}`}>
          {message.text}
        </p>
      )}

      <p className="text-sm text-slate-500">Товаров: {shown.length}</p>

      <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {shown.map((p) => (
          <li key={p.id} className={`p-4 rounded-2xl border shadow-sm space-y-3 ${p.hidden ? "bg-slate-100 border-slate-300 border-dashed" : "bg-white border-slate-200/70"}`}>
            <div className="flex gap-3">
              <div className="relative shrink-0 w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden">
                {p.image ? (
                  <Image src={p.image.url} alt="" fill sizes="64px" className="object-contain p-1" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-slate-300">
                    <i className="fa-solid fa-image" />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900 leading-snug">{p.title || "Без названия"}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{categoryTitle.get(p.categoryId ?? "") ?? "Без категории"}</p>
                {p.hidden && <p className="text-xs font-semibold text-amber-700 mt-0.5">Скрыт с сайта</p>}
              </div>
            </div>

            {/* key: после сохранения поле берёт новую цену */}
            <PriceEditor key={`${p.rev}-${p.id}`} product={p} busy={busyId === p.id} onSave={(fields) => quickSave(p, fields)} />

            <div className="flex gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={p.inStock}
                disabled={busyId === p.id}
                onClick={() => quickSave(p, { inStock: !p.inStock })}
                className={`flex-1 min-h-11 rounded-xl text-sm font-semibold border transition disabled:opacity-50 ${
                  p.inStock ? "bg-brand-50 border-brand-100 text-brand-800" : "bg-amber-50 border-amber-200 text-amber-800"
                }`}
              >
                <i className={`fa-solid ${p.inStock ? "fa-toggle-on" : "fa-toggle-off"} mr-2`} />
                {p.inStock ? "В наличии" : "Под заказ"}
              </button>
              <button type="button" onClick={() => setEditing(p)} className="flex-1 min-h-11 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition">
                <i className="fa-solid fa-pen mr-2" />
                Изменить
              </button>
            </div>
          </li>
        ))}
      </ul>

      {editing && (
        <ProductEditor
          product={editing === "new" ? null : editing}
          categories={catalog.categories}
          onClose={() => setEditing(null)}
          onSubmit={async (action, fields) => {
            const product = editing === "new" ? null : editing;
            await send(action, product, fields);
            setEditing(null);
            setMessage({
              ok: true,
              text: {
                create: "Товар добавлен на сайт",
                update: `Сохранено: ${product?.title}`,
                hide: `Скрыт с сайта: ${product?.title}`,
                show: `Снова на сайте: ${product?.title}`,
                delete: `Удалён: ${product?.title}`,
              }[action],
            });
          }}
        />
      )}
    </div>
  );
}
