"use client";

import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, useTransition, type ReactNode } from "react";
import type { ChinaCatalogFacet } from "@/lib/china/types";
import styles from "@/components/mobile-de/MobileDeCatalog.module.css";

export function ChinaFilterForm({ children, resetHref }: { children: ReactNode; resetHref: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [resetVersion, setResetVersion] = useState(0);

  return <form className={styles.filters} action="/catalog/china" method="get" aria-busy={pending} onSubmit={(event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim()) params.set(key, value.trim());
    }
    startTransition(() => router.push(`/catalog/china?${params}`, { scroll: false }));
  }}>
    <div className={styles.filterHeading}>
      <span><SlidersHorizontal size={17} /> Фильтры</span>
      <Link href={resetHref} scroll={false} onNavigate={() => setResetVersion((value) => value + 1)}>Сбросить</Link>
    </div>
    <Fragment key={resetVersion}>{children}</Fragment>
  </form>;
}

export function ChinaBrandModelFields({ brands, initialBrand, initialModel, initialModels }: {
  brands: ChinaCatalogFacet[];
  initialBrand: string;
  initialModel: string;
  initialModels: ChinaCatalogFacet[];
}) {
  const [brand, setBrand] = useState(initialBrand);
  const [model, setModel] = useState(initialModel);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<{ brand: string; models: ChinaCatalogFacet[] | null } | null>(null);

  useEffect(() => {
    if (!brand || brand === initialBrand) return;
    const controller = new AbortController();
    fetch(`/api/catalog/china/models?${new URLSearchParams({ brand })}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Models unavailable");
        return await response.json() as { models: ChinaCatalogFacet[] };
      })
      .then(({ models }) => { if (!controller.signal.aborted) setLoaded({ brand, models }); })
      .catch(() => { if (!controller.signal.aborted) setLoaded({ brand, models: null }); });
    return () => controller.abort();
  }, [brand, initialBrand, retry]);

  const current = loaded?.brand === brand ? loaded : null;
  const models = brand === initialBrand ? initialModels : current?.models ?? [];
  const loading = Boolean(brand && brand !== initialBrand && !current);
  const failed = brand !== initialBrand && current?.models === null;

  return <div className={styles.dictionaryGrid}>
    <label className={styles.field}><span>Марка</span>
      <select name="brand" value={brand} onChange={(event) => {
        setBrand(event.target.value);
        setModel("");
        setLoaded(null);
      }}>
        <option value="">Все марки</option>
        {brand && !brands.some((item) => item.value === brand) && <option value={brand}>{brand}</option>}
        {brands.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    <label className={styles.field}><span>Модель</span>
      <select name="model" value={model} disabled={!brand || loading || failed} onChange={(event) => setModel(event.target.value)}>
        <option value="">{!brand ? "Сначала выберите марку" : loading ? "Загружаем модели…" : failed ? "Модели недоступны" : "Все модели"}</option>
        {model && !models.some((item) => item.value === model) && <option value={model}>{model}</option>}
        {models.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      {failed && <button type="button" onClick={() => { setLoaded(null); setRetry((value) => value + 1); }}>Повторить загрузку моделей</button>}
    </label>
  </div>;
}
