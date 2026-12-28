import { revalidatePath } from "next/cache";
import {
  AdminError,
  adminRoute,
  createProduct,
  deleteProduct,
  hideProduct,
  listAdminProducts,
  showProduct,
  updateProduct,
} from "@/lib/admin-products";

// Товары для вкладки «Товары». Лежит под /admin — закрыт тем же паролем (middleware.ts)
export const dynamic = "force-dynamic";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function GET(req: Request) {
  return adminRoute(req, listAdminProducts);
}

export function POST(req: Request) {
  return adminRoute(req, async () => {
    const body: unknown = await req.json().catch(() => null);
    if (!isObject(body)) throw new AdminError("Пустой запрос");
    const fields = isObject(body.fields) ? body.fields : {};

    if (body.action === "create") await createProduct(fields);
    else if (body.action === "update") await updateProduct(body.id, body.rev, fields);
    else if (body.action === "hide") await hideProduct(body.id);
    else if (body.action === "show") await showProduct(body.id);
    else if (body.action === "delete") await deleteProduct(body.id);
    else throw new AdminError("Неизвестное действие");

    revalidatePath("/", "layout"); // сайт обновится, не дожидаясь минуты
    return listAdminProducts();
  });
}
