import { randomUUID } from "node:crypto";
import { createClient, type SanityClient, type SanityDocument } from "next-sanity";
import { apiVersion, dataset, projectId } from "@/sanity/env";
import { slugify } from "@/sanity/lib/slugify";
import { urlFor } from "@/sanity/lib/image";
import type { SanityImageObject } from "@sanity/image-url/lib/types/types";

// Чтение и запись товаров для вкладки «Товары» в админке. Только на сервере: нужен токен записи.
// Документы те же, что в Studio: скрытый товар — это черновик (drafts.<id>) без опубликованной версии.

export type AdminImage = { key: string; assetId: string; url: string };
export type AdminSpec = { key: string; label: string; value: string };

export type AdminProduct = {
  id: string;
  rev: string; // версия документа: не даём затереть чужую правку
  hidden: boolean;
  title: string;
  slug: string;
  categorySlug: string | null;
  categoryId: string | null;
  price: number | null; // с НДС
  priceVat: number | null; // без НДС; на сайте — только если пустая price
  inStock: boolean;
  forHomeCafe: boolean;
  sortOrder: number | null;
  image: AdminImage | null;
  imageAlt: string;
  gallery: AdminImage[];
  shortDescription: string;
  description: string;
  specs: AdminSpec[];
  seoTitle: string;
  seoDescription: string;
};

export type AdminCategory = { id: string; title: string; parentTitle: string | null };

/** Ошибка с текстом для владельца сайта */
export class AdminError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/* ---------- доступ ---------- */

/**
 * Пароль уже проверил middleware.ts; здесь — второй рубеж для записи: пароль задан и верный,
 * а запрос пришёл с нашей страницы (браузер сам прикладывает пароль и к запросам с чужих сайтов).
 */
export function assertAdmin(req: Request) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new AdminError("На сервере не задан ADMIN_PASSWORD", 503);

  const encoded = req.headers.get("authorization")?.split(" ")[1] ?? "";
  if (Buffer.from(encoded, "base64").toString("latin1") !== `admin:${password}`) {
    throw new AdminError("Нужен вход в админку", 401);
  }

  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (!origin || URL.parse(origin)?.host !== req.headers.get("host")) {
      throw new AdminError("Запрос не со страницы админки", 403);
    }
  }
}

function writeClient(): SanityClient {
  const token = process.env.SANITY_API_WRITE_TOKEN;
  if (!token) {
    throw new AdminError(
      "Не задан ключ записи SANITY_API_WRITE_TOKEN. Добавьте его в Vercel: Settings → Environment Variables, и пересоберите сайт.",
      503,
    );
  }
  return createClient({ projectId, dataset, apiVersion, token, useCdn: false, perspective: "raw" });
}

/* ---------- чтение ---------- */

type SanityImage = { _type?: string; _key?: string; asset?: { _ref: string }; alt?: string };

type ProductDoc = SanityDocument & {
  title?: string;
  slug?: { current?: string };
  categoryRef?: { _ref: string };
  categorySlug?: string | null;
  price?: number;
  priceVat?: number;
  inStock?: boolean;
  forHomeCafe?: boolean;
  sortOrder?: number;
  image?: SanityImage;
  gallery?: SanityImage[];
  shortDescription?: string;
  description?: string;
  specs?: { _key?: string; label?: string; value?: string }[];
  seoTitle?: string;
  seoDescription?: string;
};

const draftId = (id: string) => `drafts.${id}`;
const isDraft = (doc: { _id: string }) => doc._id.startsWith("drafts.");
const baseId = (id: string) => id.replace(/^drafts\./, "");

function toImage(image: SanityImage | undefined, index = 0): AdminImage | null {
  if (!image?.asset?._ref) return null;
  return {
    key: image._key ?? `i${index}`,
    assetId: image.asset._ref,
    url: urlFor(image as unknown as SanityImageObject).url(),
  };
}

function toAdminProduct(doc: ProductDoc): AdminProduct {
  return {
    id: baseId(doc._id),
    rev: doc._rev,
    hidden: isDraft(doc),
    title: doc.title ?? "",
    slug: doc.slug?.current ?? "",
    categorySlug: doc.categorySlug ?? null,
    categoryId: doc.categoryRef?._ref ?? null,
    price: doc.price ?? null,
    priceVat: doc.priceVat ?? null,
    inStock: doc.inStock ?? true,
    forHomeCafe: doc.forHomeCafe ?? false,
    sortOrder: doc.sortOrder ?? null,
    image: toImage(doc.image),
    imageAlt: doc.image?.alt ?? "",
    gallery: (doc.gallery ?? []).map(toImage).filter((i): i is AdminImage => i !== null),
    shortDescription: doc.shortDescription ?? "",
    description: doc.description ?? "",
    specs: (doc.specs ?? []).map((s, i) => ({ key: s._key ?? `s${i}`, label: s.label ?? "", value: s.value ?? "" })),
    seoTitle: doc.seoTitle ?? "",
    seoDescription: doc.seoDescription ?? "",
  };
}

export async function listAdminProducts(): Promise<{ products: AdminProduct[]; categories: AdminCategory[] }> {
  const { docs, categories } = await writeClient().fetch<{ docs: ProductDoc[]; categories: AdminCategory[] }>(`{
    "docs": *[_type == "product" && !(_id in path("versions.**"))]
      | order(coalesce(sortOrder, 999) asc, _createdAt desc) { ..., "categorySlug": categoryRef->slug.current },
    "categories": *[_type == "category" && defined(slug.current) && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]
      | order(coalesce(parent->sortOrder, sortOrder, 999) asc, defined(parent) asc, title asc) {
        "id": _id, title, "parentTitle": parent->title
      }
  }`);

  // опубликованная версия важнее; черновик без неё — скрытый товар
  const published = new Set(docs.filter((d) => !isDraft(d)).map((d) => d._id));
  return {
    products: docs.filter((d) => !isDraft(d) || !published.has(baseId(d._id))).map(toAdminProduct),
    categories,
  };
}

/* ---------- проверка полей ---------- */

type Input = Record<string, unknown>;

const TEXT_FIELDS = {
  shortDescription: 1000,
  description: 20000,
  seoTitle: 200,
  seoDescription: 500,
} as const;

const NUMBER_FIELDS = { price: "Цена с НДС", priceVat: "Цена без НДС", sortOrder: "Порядок" } as const;

function text(value: unknown, max: number, label: string): string {
  if (typeof value !== "string") throw new AdminError(`Неверное значение: ${label}`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new AdminError(`Слишком длинный текст: ${label}`);
  return trimmed;
}

function assetRef(value: unknown): string {
  if (typeof value !== "string" || !/^image-[A-Za-z0-9]+-\d+x\d+-[a-z]+$/.test(value)) {
    throw new AdminError("Неверное фото — загрузите его заново");
  }
  return value;
}

const newImage = (ref: string) => ({ _type: "image", asset: { _type: "reference", _ref: ref } });

/** Поля формы → изменения документа. Берём только присланные поля, остальные не трогаем. */
function toPatch(input: Input, current?: ProductDoc): { set: Record<string, unknown>; unset: string[] } {
  const set: Record<string, unknown> = {};
  const unset: string[] = [];
  const put = (field: string, value: unknown) => {
    if (value === "" || value === null) unset.push(field);
    else set[field] = value;
  };

  if ("title" in input) {
    const title = text(input.title, 200, "название");
    if (!title) throw new AdminError("Введите название товара");
    set.title = title;
  }
  if ("categoryId" in input) {
    if (typeof input.categoryId !== "string" || !/^[\w-]+$/.test(input.categoryId)) {
      throw new AdminError("Выберите категорию — без неё товара нет в каталоге");
    }
    set.categoryRef = { _type: "reference", _ref: input.categoryId };
  }
  for (const [field, max] of Object.entries(TEXT_FIELDS)) {
    if (field in input) put(field, text(input[field], max, field));
  }
  for (const [field, label] of Object.entries(NUMBER_FIELDS)) {
    if (!(field in input)) continue;
    const value = input[field];
    if (value !== null && (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1e9)) {
      throw new AdminError(`Неверное число: ${label}`);
    }
    put(field, value);
  }
  for (const field of ["inStock", "forHomeCafe"]) {
    if (!(field in input)) continue;
    if (typeof input[field] !== "boolean") throw new AdminError("Неверное значение переключателя");
    set[field] = input[field];
  }

  if ("specs" in input) {
    if (!Array.isArray(input.specs) || input.specs.length > 60) throw new AdminError("Неверные характеристики");
    const old = new Map((current?.specs ?? []).map((s) => [s._key, s]));
    set.specs = (input.specs as Input[]).map((s) => {
      const label = text(s.label, 200, "характеристика");
      const value = text(s.value, 1000, "характеристика");
      if (!label || !value) throw new AdminError("У каждой характеристики нужны название и значение");
      const kept = old.get(String(s.key));
      return { ...kept, _key: kept?._key ?? randomUUID().slice(0, 12), label, value };
    });
  }

  // фото, которые не меняли, сохраняем как есть — вместе с кадрированием из Studio
  if ("image" in input || "imageAlt" in input) {
    const ref =
      "image" in input ? (input.image === null ? null : assetRef(input.image)) : (current?.image?.asset?._ref ?? null);
    if (ref === null) {
      unset.push("image");
    } else {
      const alt = "imageAlt" in input ? text(input.imageAlt, 300, "подпись к фото") : (current?.image?.alt ?? "");
      const image: SanityImage = {
        ...(current?.image?.asset?._ref === ref ? current.image : newImage(ref)),
        alt,
      };
      if (!alt) delete image.alt;
      set.image = image;
    }
  }
  if ("gallery" in input) {
    if (!Array.isArray(input.gallery) || input.gallery.length > 30) throw new AdminError("Слишком много фото");
    const old = new Map((current?.gallery ?? []).map((g) => [g._key, g]));
    set.gallery = (input.gallery as Input[]).map((g) => {
      const ref = assetRef(g.assetId);
      const kept = old.get(String(g.key));
      return kept?.asset?._ref === ref ? kept : { ...newImage(ref), _key: randomUUID().slice(0, 12) };
    });
  }

  return { set, unset };
}

/* ---------- запись ---------- */

function checkId(id: unknown): string {
  if (typeof id !== "string" || !/^[\w-]+$/.test(id)) throw new AdminError("Товар не найден", 404);
  return id;
}

async function loadProduct(client: SanityClient, rawId: unknown) {
  const id = checkId(rawId);
  const docs = await client.fetch<ProductDoc[]>(`*[_type == "product" && _id in [$id, $draft]]`, {
    id,
    draft: draftId(id),
  });
  const published = docs.find((d) => !isDraft(d));
  const draft = docs.find(isDraft);
  if (!published && !draft) throw new AdminError("Товар не найден — обновите страницу", 404);
  return { id, published, draft };
}

export async function createProduct(input: Input): Promise<string> {
  const client = writeClient();
  // обязательные поля проверяем, даже если их не прислали
  const { set } = toPatch({ ...input, title: input.title ?? "", categoryId: input.categoryId ?? "" });

  const slugs = new Set(await client.fetch<string[]>(`*[_type == "product" && defined(slug.current)].slug.current`));
  const base = slugify(String(set.title)).slice(0, 90).replace(/-+$/, "") || "tovar";
  let slug = base;
  for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;

  const id = randomUUID();
  await client
    .transaction()
    .create({ inStock: true, ...set, _id: id, _type: "product", slug: { _type: "slug", current: slug } })
    .commit();
  return id;
}

export async function updateProduct(rawId: unknown, rev: unknown, input: Input) {
  const client = writeClient();
  const { id, published, draft } = await loadProduct(client, rawId);
  const main = published ?? draft!;
  if (main._rev !== rev) {
    throw new AdminError("Товар успели изменить в другом окне или в Studio. Обновите список и повторите.", 409);
  }

  const tx = client.transaction();
  // если в Studio лежит неопубликованный черновик, правим и его: иначе его публикация вернёт старую цену
  for (const doc of [published, draft]) {
    if (!doc) continue;
    const { set, unset } = toPatch(input, doc);
    tx.patch(doc._id, (p) => p.set(set).unset(unset).ifRevisionId(doc._rev));
  }
  await tx.commit();
  return id;
}

/** Убирает товар с сайта, но не удаляет: в Studio он остаётся черновиком */
export async function hideProduct(rawId: unknown) {
  const client = writeClient();
  const { id, published, draft } = await loadProduct(client, rawId);
  if (!published) return;

  const usedIn = await client.fetch<{ _type: string; title?: string }[]>(`*[references($id)]{ _type, title }`, { id });
  if (usedIn.length > 0) {
    const names = usedIn.map((d) => (d._type === "homePage" ? "3D-кабинеты на главной" : `«${d.title ?? d._type}»`));
    throw new AdminError(
      `Товар привязан в Studio: ${[...new Set(names)].join(", ")}. Сначала уберите его оттуда.`,
      409,
    );
  }

  const tx = client.transaction();
  if (!draft) tx.create({ ...published, _id: draftId(id) });
  await tx.delete(id).commit();
}

export async function showProduct(rawId: unknown) {
  const client = writeClient();
  const { id, published, draft } = await loadProduct(client, rawId);
  if (published || !draft) return;
  if (!draft.title || !draft.categoryRef) throw new AdminError("Сначала заполните название и категорию");

  // товар могли создать в Studio без адреса или с уже занятым
  const slug = draft.slug?.current;
  if (!slug) throw new AdminError("У товара нет адреса страницы — задайте его в Studio");
  const taken = await client.fetch<number>(
    `count(*[_type == "product" && slug.current == $slug && !(_id in [$id, $draft])])`,
    { slug, id, draft: draftId(id) },
  );
  if (taken > 0) throw new AdminError("Адрес страницы занят другим товаром — измените его в Studio");

  await client
    .transaction()
    .create({ ...draft, _id: id })
    .delete(draft._id)
    .commit();
}

/** Удаляет навсегда. Только скрытые товары: сначала «Скрыть», потом «Удалить» */
export async function deleteProduct(rawId: unknown) {
  const client = writeClient();
  const { published, draft } = await loadProduct(client, rawId);
  if (published) throw new AdminError("Сначала скройте товар с сайта");
  await client.delete(draft!._id);
}

export async function uploadImage(file: File): Promise<AdminImage> {
  const asset = await writeClient().assets.upload("image", Buffer.from(await file.arrayBuffer()), {
    filename: file.name,
    contentType: file.type,
  });
  return { key: randomUUID().slice(0, 12), assetId: asset._id, url: asset.url };
}

/** Общая обёртка маршрутов: проверка доступа и понятный текст ошибки */
export async function adminRoute(req: Request, run: () => Promise<unknown>): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  try {
    assertAdmin(req);
    return Response.json(await run(), { headers });
  } catch (e) {
    if (e instanceof AdminError) return Response.json({ error: e.message }, { status: e.status, headers });
    const status = (e as { statusCode?: number }).statusCode;
    console.error("admin/products:", e instanceof Error ? e.message : e);
    const error =
      status === 401 || status === 403
        ? "Sanity не принял ключ записи: проверьте SANITY_API_WRITE_TOKEN и его права (нужен Editor)"
        : status === 409
          ? "Товар успели изменить. Обновите список и повторите."
          : "Не удалось сохранить в Sanity. Попробуйте ещё раз.";
    return Response.json({ error }, { status: status === 409 ? 409 : 502, headers });
  }
}
