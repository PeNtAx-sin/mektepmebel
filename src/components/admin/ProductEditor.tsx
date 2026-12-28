"use client";

import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import type { AdminCategory, AdminImage, AdminProduct } from "@/lib/admin-products";
import { uploadPhoto, type ProductAction } from "./ProductManager";

const inputCls =
  "w-full px-4 py-3 text-base text-slate-800 placeholder:text-slate-400 bg-white border border-slate-200 rounded-xl focus:border-school-blue focus:ring-4 focus:ring-school-blue/10 outline-none transition";
const digits = (s: string) => s.replace(/\D/g, "").slice(0, 9);
const toNumber = (s: string) => (s === "" ? null : Number(s));
const toText = (n: number | null | undefined) => (n != null ? String(n) : "");

const MAX_SIDE = 2000;

/** Уменьшает фото до 2000 px и переводит в JPEG: снимок с телефона весит больше, чем принимает сервер */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`Не удалось открыть «${file.name}». Подходят JPG, PNG и WebP.`);
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff"; // прозрачный фон PNG станет белым, а не чёрным
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Не удалось подготовить фото"))), "image/jpeg", 0.9),
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function initialForm(p: AdminProduct | null) {
  return {
    title: p?.title ?? "",
    categoryId: p?.categoryId ?? "",
    price: toText(p?.price),
    priceVat: toText(p?.priceVat),
    inStock: p?.inStock ?? true,
    forHomeCafe: p?.forHomeCafe ?? false,
    sortOrder: toText(p?.sortOrder),
    image: p?.image ?? null,
    imageAlt: p?.imageAlt ?? "",
    gallery: p?.gallery ?? [],
    shortDescription: p?.shortDescription ?? "",
    description: p?.description ?? "",
    specs: p?.specs ?? [],
    seoTitle: p?.seoTitle ?? "",
    seoDescription: p?.seoDescription ?? "",
  };
}

/** Форма → поля запроса */
function toFields(form: ReturnType<typeof initialForm>): Record<string, unknown> {
  return {
    ...form,
    price: toNumber(form.price),
    priceVat: toNumber(form.priceVat),
    sortOrder: toNumber(form.sortOrder),
    image: form.image?.assetId ?? null,
    gallery: form.gallery.map(({ key, assetId }) => ({ key, assetId })),
    specs: form.specs.filter((s) => s.label.trim() || s.value.trim()),
  };
}

/** Окно товара: все поля из Studio, кроме адреса страницы */
export default function ProductEditor({
  product,
  categories,
  onClose,
  onSubmit,
}: {
  product: AdminProduct | null; // null — новый товар
  categories: AdminCategory[];
  onClose: () => void;
  onSubmit: (action: ProductAction, fields?: object) => Promise<void>;
}) {
  const [initial] = useState(() => initialForm(product));
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [ask, setAsk] = useState<"close" | "hide" | "delete" | null>(null);

  const patch = (p: Partial<typeof form>) => setForm((f) => ({ ...f, ...p }));

  // отправляем только то, что изменили
  const before = toFields(initial);
  const changes = Object.fromEntries(
    Object.entries(toFields(form)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k])),
  );
  const dirty = Object.keys(changes).length > 0;

  // страница под окном не прокручивается
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const run = async (action: ProductAction, fields?: object) => {
    setBusy(true);
    setError("");
    try {
      await onSubmit(action, fields);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить");
      setAsk(null);
      setBusy(false);
    }
  };

  const save = () => {
    if (!form.title.trim()) return setError("Введите название товара");
    if (!form.categoryId) return setError("Выберите категорию — без неё товара нет в каталоге");
    if (product) run("update", changes);
    else run("create", toFields(form));
  };

  const addPhotos = async (files: FileList | null, onDone: (images: AdminImage[]) => void) => {
    if (!files?.length) return;
    setUploading(true);
    setError("");
    const done: AdminImage[] = [];
    try {
      for (const file of files) done.push(await uploadPhoto(await shrink(file)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить фото");
    } finally {
      if (done.length > 0) onDone(done);
      setUploading(false);
    }
  };

  const setSpec = (key: string, p: { label?: string; value?: string }) =>
    patch({ specs: form.specs.map((s) => (s.key === key ? { ...s, ...p } : s)) });

  const locked = busy || uploading;

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 flex sm:items-center justify-center sm:p-6">
      <div role="dialog" aria-modal="true" aria-label={product ? "Изменить товар" : "Новый товар"} className="bg-slate-50 w-full max-w-2xl h-full sm:h-auto sm:max-h-full sm:rounded-3xl flex flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-white border-b border-slate-200">
          <h2 className="text-lg font-black text-slate-900 truncate">{product ? product.title || "Без названия" : "Новый товар"}</h2>
          <button type="button" onClick={() => (dirty ? setAsk("close") : onClose())} disabled={locked} aria-label="Закрыть" className="shrink-0 w-11 h-11 rounded-xl bg-slate-100 text-slate-600">
            <i className="fa-solid fa-xmark text-lg" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 space-y-6">
          <Field label="Название">
            <input value={form.title} onChange={(e) => patch({ title: e.target.value })} placeholder="Парта школьная двухместная Синяя" className={inputCls} />
          </Field>

          <Field label="Категория" hint="Для парт выбирайте подкатегорию: товар появится и в ней, и в «Школьных партах».">
            <select value={form.categoryId} onChange={(e) => patch({ categoryId: e.target.value })} className={inputCls}>
              <option value="">Выберите категорию…</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.parentTitle ? `— ${c.title}` : c.title}
                </option>
              ))}
            </select>
          </Field>

          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Цена без НДС, ₸">
                <input inputMode="numeric" value={form.priceVat} onChange={(e) => patch({ priceVat: digits(e.target.value) })} className={inputCls} />
              </Field>
              <Field label="Цена с НДС, ₸">
                <input inputMode="numeric" value={form.price} onChange={(e) => patch({ price: digits(e.target.value) })} className={inputCls} />
              </Field>
            </div>
            <p className="text-xs text-slate-500">
              {form.price
                ? "На сайте будет цена с НДС."
                : form.priceVat
                  ? "На сайте будет цена без НДС."
                  : "Обе цены пустые — на сайте будет «По запросу»."}
            </p>
          </div>

          <div className="space-y-2">
            {(
              [
                ["inStock", "В наличии", "Выключите — на сайте будет «Под заказ»"],
                ["forHomeCafe", "Подходит для дома, кафе и офиса", "Попадёт на страницу «Пластиковые стулья»"],
              ] as const
            ).map(([field, label, hint]) => (
              <label key={field} className="flex items-center gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer">
                <input type="checkbox" checked={form[field]} onChange={(e) => patch({ [field]: e.target.checked })} className="w-5 h-5 accent-school-blue shrink-0" />
                <span>
                  <span className="block text-sm font-semibold text-slate-800">{label}</span>
                  <span className="block text-xs text-slate-500">{hint}</span>
                </span>
              </label>
            ))}
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-700">Главное фото</p>
            <div className="flex items-center gap-4">
              <div className="relative w-28 h-28 shrink-0 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                {form.image ? (
                  <Image src={form.image.url} alt="" fill sizes="112px" className="object-contain p-1" />
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-3xl text-slate-300">
                    <i className="fa-solid fa-image" />
                  </span>
                )}
              </div>
              <label className={`min-h-11 px-4 flex items-center bg-white border border-slate-300 rounded-xl text-sm font-semibold text-school-blue cursor-pointer ${locked ? "opacity-50 pointer-events-none" : ""}`}>
                {uploading ? "Загружаю…" : form.image ? "Заменить фото" : "Выбрать фото"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={locked}
                  className="sr-only"
                  onChange={(e) => {
                    addPhotos(e.target.files, ([image]) => patch({ image }));
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-700">Дополнительные фото</p>
            <div className="flex flex-wrap gap-3">
              {form.gallery.map((g) => (
                <div key={g.key} className="relative w-20 h-20 bg-white border border-slate-200 rounded-xl">
                  <Image src={g.url} alt="" fill sizes="80px" className="object-contain p-1" />
                  <button type="button" onClick={() => patch({ gallery: form.gallery.filter((x) => x.key !== g.key) })} aria-label="Убрать фото" className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-white border border-slate-300 text-rose-600 shadow">
                    <i className="fa-solid fa-xmark text-sm" />
                  </button>
                </div>
              ))}
              <label className={`w-20 h-20 flex items-center justify-center border-2 border-dashed border-slate-300 rounded-xl text-school-blue cursor-pointer ${locked ? "opacity-50 pointer-events-none" : ""}`}>
                <i className="fa-solid fa-plus" />
                <span className="sr-only">Добавить фото</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={locked}
                  className="sr-only"
                  onChange={(e) => {
                    addPhotos(e.target.files, (images) => setForm((f) => ({ ...f, gallery: [...f.gallery, ...images] })));
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>

          <Field label="Краткое описание" hint="1–2 предложения для карточки. Для типовых парт и Z-стула можно оставить пустым: сайт подставит готовое.">
            <textarea rows={3} value={form.shortDescription} onChange={(e) => patch({ shortDescription: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Полное описание" hint="Абзацы разделяйте пустой строкой.">
            <textarea rows={7} value={form.description} onChange={(e) => patch({ description: e.target.value })} className={inputCls} />
          </Field>

          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-700">Характеристики</p>
            {form.specs.map((s) => (
              <div key={s.key} className="flex gap-2">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input value={s.label} onChange={(e) => setSpec(s.key, { label: e.target.value })} placeholder="Например: Высота" aria-label="Характеристика" className={inputCls} />
                  <input value={s.value} onChange={(e) => setSpec(s.key, { value: e.target.value })} placeholder="Например: 760 мм" aria-label="Значение" className={inputCls} />
                </div>
                <button type="button" onClick={() => patch({ specs: form.specs.filter((x) => x.key !== s.key) })} aria-label="Убрать характеристику" className="shrink-0 w-11 h-12 rounded-xl text-slate-400 hover:text-rose-600">
                  <i className="fa-solid fa-trash-can" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => patch({ specs: [...form.specs, { key: `new-${Date.now()}`, label: "", value: "" }] })} className="w-full min-h-11 border-2 border-dashed border-slate-300 rounded-xl text-sm font-semibold text-school-blue">
              <i className="fa-solid fa-plus mr-2" />
              Добавить характеристику
            </button>
          </div>

          <details className="bg-white border border-slate-200 rounded-2xl">
            <summary className="px-4 py-3 text-sm font-semibold text-slate-700 cursor-pointer">Порядок в каталоге и поисковики</summary>
            <div className="px-4 pb-4 space-y-4">
              <Field label="Порядок в каталоге" hint="Меньше — выше. Пусто — после пронумерованных, новые первыми.">
                <input inputMode="numeric" value={form.sortOrder} onChange={(e) => patch({ sortOrder: digits(e.target.value) })} className={inputCls} />
              </Field>
              {form.image && (
                <Field label="Подпись к фото" hint="Что на фото, для поисковиков. Пусто — подставится название.">
                  <input value={form.imageAlt} onChange={(e) => patch({ imageAlt: e.target.value })} className={inputCls} />
                </Field>
              )}
              <Field label="Заголовок для поиска" hint="До 45 символов. Пусто — составится из названия.">
                <input value={form.seoTitle} onChange={(e) => patch({ seoTitle: e.target.value })} className={inputCls} />
              </Field>
              <Field label="Описание для поиска" hint="До 160 символов. Пусто — составится само.">
                <textarea rows={3} value={form.seoDescription} onChange={(e) => patch({ seoDescription: e.target.value })} className={inputCls} />
              </Field>
            </div>
          </details>

          {product && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
              {product.hidden ? (
                <>
                  <button type="button" onClick={() => run("show")} disabled={locked || dirty} className="min-h-11 px-4 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 disabled:opacity-50">
                    <i className="fa-solid fa-eye mr-2" />
                    Вернуть на сайт
                  </button>
                  <button type="button" onClick={() => setAsk("delete")} disabled={locked} className="min-h-11 px-4 bg-white border border-rose-200 rounded-xl text-sm font-semibold text-rose-700 disabled:opacity-50">
                    <i className="fa-solid fa-trash-can mr-2" />
                    Удалить навсегда
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setAsk("hide")} disabled={locked || dirty} className="min-h-11 px-4 bg-white border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 disabled:opacity-50">
                  <i className="fa-solid fa-eye-slash mr-2" />
                  Скрыть с сайта
                </button>
              )}
              {dirty && <p className="w-full text-xs text-slate-500">Сначала сохраните изменения, потом меняйте видимость.</p>}
            </div>
          )}
        </div>

        <footer className="px-4 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white border-t border-slate-200 space-y-3">
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {ask ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-800">
                {ask === "close" && "Закрыть без сохранения? Изменения пропадут."}
                {ask === "hide" && "Скрыть товар? Он исчезнет с сайта, но останется здесь — его можно вернуть."}
                {ask === "delete" && "Удалить товар навсегда? Вернуть его будет нельзя."}
              </p>
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => (ask === "close" ? onClose() : run(ask))} className={`flex-1 min-h-12 text-white rounded-xl text-sm font-bold disabled:opacity-50 ${ask === "delete" ? "bg-rose-700" : "bg-slate-900"}`}>
                  {ask === "close" ? "Закрыть" : ask === "hide" ? "Скрыть" : "Удалить навсегда"}
                </button>
                <button type="button" disabled={busy} onClick={() => setAsk(null)} className="flex-1 min-h-12 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold">
                  Отмена
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={save} disabled={locked || !dirty} className="w-full min-h-12 bg-school-blue text-white rounded-xl text-base font-bold disabled:opacity-40">
              {busy ? "Сохраняю…" : product ? "Сохранить" : "Добавить на сайт"}
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
