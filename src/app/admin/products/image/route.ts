import { AdminError, adminRoute, uploadImage } from "@/lib/admin-products";

// Загрузка фото товара в Sanity. Браузер заранее уменьшает фото (ProductManager.tsx)
export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024; // у Vercel предел запроса 4,5 МБ

export function POST(req: Request) {
  return adminRoute(req, async () => {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) throw new AdminError("Выберите фото");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new AdminError("Подходят только фото JPG, PNG и WebP");
    }
    if (file.size > MAX_BYTES) throw new AdminError("Фото слишком большое — до 4 МБ");
    return uploadImage(file);
  });
}
