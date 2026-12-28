import Image from "next/image";
import Link from "next/link";
import AddToCartButton from "@/components/cart/AddToCartButton";
import type { Product } from "@/lib/data";
import { formatPrice, vatLabel } from "@/lib/format";
import { productWhatsappHref } from "@/lib/whatsapp";

/** priority — карточка на первом экране: фото грузится сразу, а не при прокрутке */
export default function ProductCard({ product, priority }: { product: Product; priority?: boolean }) {
  const href = `/catalog/${product.categorySlug}/${product.slug}`;

  return (
    <div className="bg-white rounded-2xl sm:rounded-3xl p-3 sm:p-5 border border-slate-200 shadow-sm hover:shadow-xl transition flex flex-col justify-between group">
      <div>
        <Link
          href={href}
          className="block relative h-36 sm:h-56 rounded-xl sm:rounded-2xl overflow-hidden mb-3 sm:mb-4 bg-white border border-slate-100"
        >
          {product.image ? (
            <Image
              src={product.image}
              alt={product.imageAlt}
              fill
              priority={priority}
              sizes="(min-width: 1280px) 25vw, 50vw"
              className="object-contain p-1.5 sm:p-3 group-hover:scale-105 transition duration-300"
            />
          ) : (
            <span className="w-full h-full flex items-center justify-center text-slate-300 text-5xl">
              <i className="fa-solid fa-couch" />
            </span>
          )}
        </Link>

        <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-snug mb-2">
          <Link href={href} className="hover:text-school-blue transition line-clamp-4 sm:line-clamp-2">
            {product.title}
          </Link>
        </h3>
        {product.shortDescription && (
          <p className="hidden sm:[display:-webkit-box] text-slate-500 text-xs line-clamp-2 mb-4">
            {product.shortDescription}
          </p>
        )}
      </div>

      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pt-2 sm:pt-4 border-t border-slate-100 mb-3">
          <span className="text-xs text-slate-500">
            {product.inStock ? "Цена за шт:" : "Под заказ"}
          </span>
          <span className="text-lg font-black text-slate-900 sm:text-right leading-tight">
            {product.price != null ? formatPrice(product.price) : "По запросу"}
            {product.price != null && (
              <span className="block text-[11px] font-normal text-slate-500">
                {vatLabel(product.vatIncluded)}
              </span>
            )}
          </span>
        </div>
        <a
          href={productWhatsappHref(product)}
          target="_blank"
          rel="nofollow noopener noreferrer"
          aria-label={`Написать в WhatsApp: ${product.title}`}
          className="mb-2 min-h-11 bg-brand-700 hover:bg-brand-800 text-white font-bold rounded-xl text-sm transition flex items-center justify-center gap-2"
        >
          <i className="fa-brands fa-whatsapp text-lg" />
          <span>
            <span className="hidden sm:inline">Написать в </span>WhatsApp
          </span>
        </a>
        <div className="flex gap-1.5 sm:gap-2">
          <Link
            href={href}
            className="flex-1 min-h-11 flex items-center justify-center bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-[11px] min-[360px]:text-xs sm:text-sm transition"
          >
            Подробнее
          </Link>
          <AddToCartButton
            variant="icon"
            item={{
              id: product.id,
              slug: product.slug,
              categorySlug: product.categorySlug,
              title: product.title,
              price: product.price,
              vatIncluded: product.vatIncluded,
            }}
          />
        </div>
      </div>
    </div>
  );
}