import { getChinaCatalogFacets } from "@/lib/china/catalog";

export async function GET(request: Request) {
  const brand = new URL(request.url).searchParams.get("brand")?.trim();
  if (!brand || brand.length > 100 || /[\u0000-\u001f]/u.test(brand)) {
    return Response.json({ error: "Выберите марку." }, { status: 400 });
  }

  try {
    const { models } = await getChinaCatalogFacets(brand);
    return Response.json({ models });
  } catch {
    return Response.json({ error: "Список моделей временно недоступен." }, { status: 503 });
  }
}
