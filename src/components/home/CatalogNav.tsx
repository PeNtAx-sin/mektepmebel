"use client";

import { useEffect, useRef, useState } from "react";

/** Разделы каталога на главной: строка прилипает под шапкой и подсвечивает раздел, который сейчас на экране */
export default function CatalogNav({ sections }: { sections: { slug: string; title: string }[] }) {
  const [active, setActive] = useState(sections[0]?.slug);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        const id = visible?.target.getAttribute("aria-labelledby");
        if (id) setActive(id.replace("section-", ""));
      },
      { rootMargin: "-25% 0px -70% 0px" },
    );
    sections.forEach((s) => {
      const el = document.getElementById(`section-${s.slug}`)?.closest("section");
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [sections]);

  // на телефоне подвигаем строку, чтобы активный раздел был виден
  useEffect(() => {
    const chip = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (chip && row.current) {
      row.current.scrollTo({ left: chip.offsetLeft - 16, behavior: "smooth" });
    }
  }, [active]);

  return (
    <nav
      aria-label="Разделы каталога"
      className="sticky top-16 sm:top-20 z-30 bg-white border-b border-slate-200 shadow-sm"
    >
      <div
        ref={row}
        className="relative max-w-7xl mx-auto px-4 sm:px-8 py-2.5 flex gap-2 overflow-x-auto [scrollbar-width:none]"
      >
        {sections.map((s) => (
          <a
            key={s.slug}
            href={`#section-${s.slug}`}
            aria-current={active === s.slug ? "true" : undefined}
            className={`shrink-0 px-4 py-2.5 rounded-full text-sm font-semibold border transition ${
              active === s.slug
                ? "bg-school-blue text-white border-school-blue"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-school-blue"
            }`}
          >
            {s.title}
          </a>
        ))}
      </div>
    </nav>
  );
}
