import type { Metadata } from "next";
import Link from "next/link";
import CatalogSections from "@/components/catalog/CatalogSections";
import SearchForm from "@/components/catalog/SearchForm";
import CatalogNav from "@/components/home/CatalogNav";
import ProjectsSection from "@/components/home/ProjectsSection";
import RoomShowcase from "@/components/home/RoomShowcase";
import OpenTenderButton from "@/components/OpenTenderButton";
import {
  catalogSections,
  getAllCategories,
  getProducts,
  getProjects,
  getRoomShowcase,
  HOME_CAFE_MENU_ITEM,
} from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Школьная мебель, парты и стулья в Казахстане | Mektep Mebel",
  absoluteTitle: true,
  description:
    "Школьная мебель в Алматы и по Казахстану: школьные парты и стулья, парты для химии и физики, спецмебель, пластиковые стулья для кафе. Цены и смета для школы.",
  path: "/",
});

// TODO: проверить каждое утверждение (склады, документы, сертификаты)
const advantages = [
  {
    icon: "fa-certificate",
    iconBox: "bg-brand-50 text-brand-600",
    title: "ГОСТ РК",
    text: "Вся продукция строго соответствует требованиям безопасности учебных заведений Республики Казахстан.",
  },
  {
    icon: "fa-warehouse",
    iconBox: "bg-blue-50 text-school-blue",
    title: "Склады в Алматы",
    text: "Крупнейший складской запас в наличии. Отгружаем заказы любого объема в день подтверждения.",
  },
  {
    icon: "fa-clipboard-check",
    iconBox: "bg-amber-50 text-school-wood",
    title: "Полный пакет тендерной документации",
    text: "Предоставляем сертификаты соответствия, СТ-KZ, паспорта изделий и закрывающие документы для бухгалтерии.",
  },
];

export default async function HomePage() {
  const [categories, products, showcase, projects] = await Promise.all([
    getAllCategories(),
    getProducts(),
    getRoomShowcase(),
    getProjects(),
  ]);
  const sections = catalogSections(categories, products);

  return (
    <>
      {/* ============ КАТАЛОГ ============ */}
      <section className="bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-3 sm:pt-8 sm:pb-5 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-8">
          <div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
              Каталог школьной мебели
            </h1>
            <p className="hidden sm:block text-slate-600 text-base mt-2">
              Парты, стулья и мебель для кабинетов с доставкой по Казахстану
            </p>
          </div>
          <div className="w-full md:w-80 shrink-0">
            <SearchForm />
          </div>
        </div>
      </section>
      {/* общая обёртка: строка разделов прилипает, только пока на экране каталог */}
      <div>
        <CatalogNav sections={sections.map(({ slug, title }) => ({ slug, title }))} />
        <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-5 pb-14 sm:pt-8 sm:pb-20">
          <CatalogSections sections={sections} wide />
        </div>
      </div>

      {/* ============ 3D-КАБИНЕТЫ И СМЕТА ============ */}
      <section className="relative bg-gradient-to-br from-slate-900 via-school-blue to-slate-900 text-white py-14 lg:py-20 overflow-hidden">
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:16px_16px]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-5">
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
              Оснастим класс, кабинет или всю школу
            </h2>
            <p className="text-slate-300 text-base sm:text-lg max-w-xl leading-relaxed">
              Для школ, гимназий, университетов и детских садов. Пришлите список мебели, и мы
              подготовим смету и коммерческое предложение.
            </p>
            <OpenTenderButton className="w-full sm:w-auto bg-brand-700 hover:bg-brand-800 text-white font-bold px-8 py-4 rounded-xl shadow-lg transition flex items-center justify-center gap-3 text-base">
              <i className="fa-solid fa-calculator" /> Запросить смету
            </OpenTenderButton>
          </div>

          {showcase && <RoomShowcase showcase={showcase} projectIds={projects.map((p) => p.id)} />}
        </div>
      </section>

      {/* ============ ГОТОВЫЕ ПРОЕКТЫ ============ */}
      {projects.length > 0 && <ProjectsSection projects={projects} />}

      {/* ============ ПРЕИМУЩЕСТВА ============ */}
      <section className="bg-slate-100 py-14 sm:py-20 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-16">
            <span className="text-brand-600 font-bold text-xs uppercase tracking-wider block mb-2">
              Наши преимущества
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900">
              Почему школы и гимназии выбирают нас
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-8">
            {advantages.map((a) => (
              <div
                key={a.title}
                className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200"
              >
                <div
                  className={`w-14 h-14 ${a.iconBox} rounded-2xl flex items-center justify-center text-2xl mb-6`}
                >
                  <i className={`fa-solid ${a.icon}`} />
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-3">{a.title}</h3>
                <p className="text-slate-600 text-sm leading-relaxed">{a.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============ SEO-ТЕКСТ ============ */}
      <section className="py-16 max-w-4xl mx-auto px-4 sm:px-8 text-sm text-slate-600 leading-relaxed space-y-4">
        <h2 className="text-2xl font-black text-slate-900">Школьная мебель и стулья в Казахстане</h2>
        <p>
          {site.name} — школьная мебель в Алматы с доставкой по Казахстану. В каталоге — <Link href="/catalog/party" className="text-school-blue hover:underline">школьные парты</Link>{" "}
          одноместные и двухместные,{" "}
          <Link href="/catalog/stulya" className="text-school-blue hover:underline">школьные стулья</Link>,{" "}
          <Link href="/catalog/party-dlya-himii-i-fiziki" className="text-school-blue hover:underline">
            парты для кабинетов химии и физики
          </Link>{" "}
          и <Link href="/catalog/spec-mebel" className="text-school-blue hover:underline">спецмебель</Link> для
          актовых залов и учительских. Парты и стулья подбирают по ростовым группам учеников, чтобы
          высота стола и сиденья подходила к росту ребёнка.
        </p>
        <p>
          Стулья с пластиковым сиденьем на металлическом каркасе подходят не только для школы:{" "}
          <Link href={HOME_CAFE_MENU_ITEM.href} className="text-school-blue hover:underline">
            пластиковые стулья для дома, кафе и офиса
          </Link>{" "}
          легко моются и выдерживают ежедневную нагрузку.
        </p>
        <p>
          Добавьте товары в смету — мы рассчитаем стоимость комплекта для класса, школы или зала кафе
          и организуем доставку по Казахстану.
        </p>
      </section>
    </>
  );
}