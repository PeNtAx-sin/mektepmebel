import { site } from "@/lib/site";

/** Ссылка на чат WhatsApp с готовым сообщением о товаре */
export function productWhatsappHref(product: { title: string; categorySlug: string; slug: string }): string {
  const url = `${site.url}/catalog/${product.categorySlug}/${product.slug}`;
  const text = `Здравствуйте! Интересует: ${product.title}\n${url}`;
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;
}
