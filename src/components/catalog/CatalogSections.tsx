"use client";

import Link from "next/link";
import { useState } from "react";
import type { CatalogSection } from "@/lib/data";
import { plural } from "@/lib/format";
import { GridToolbar, ProductCards, sortProducts, type SortMode } from "./ProductGrid";

/** Общий каталог и общие разделы: товары разделами по категориям, сортировка — внутри каждого раздела */
export default function CatalogSections({ sections, wide }: { sections: CatalogSection[]; wide?: boolean }) {
  const [sort, setSort] = useState<SortMode>("popular");
  const total = sections.reduce((n, s) => n + s.products.length, 0);

  return (
    <div>
      <GridToolbar count={total} sort={sort} onSort={setSort} />

      <div className="space-y-10 sm:space-y-16">
        {sections.map((section, i) => (
          <section key={section.slug} aria-labelledby={`section-${section.slug}`}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1 sm:gap-2 border-b-2 border-slate-200 pb-2 sm:pb-3 mb-4 sm:mb-6">
              <h2
                id={`section-${section.slug}`}
                className="scroll-mt-36 sm:scroll-mt-44 text-xl sm:text-3xl font-black uppercase tracking-wide text-slate-900"
              >
                {section.title}
              </h2>
              <Link
                href={`/catalog/${section.slug}`}
                className="py-1.5 text-sm font-semibold text-school-blue hover:underline shrink-0"
              >
                {section.products.length}{" "}
                {plural(section.products.length, ["товар", "товара", "товаров"])} — открыть
                категорию <i className="fa-solid fa-arrow-right ml-1" />
              </Link>
            </div>
            <ProductCards products={sortProducts(section.products, sort)} wide={wide} priority={i === 0} />
          </section>
        ))}
      </div>
    </div>
  );
}
