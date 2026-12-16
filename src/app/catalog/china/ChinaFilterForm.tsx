"use client";
import Link from "next/link";
import { ArrowRight, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { INSPECTION_FILTERS } from "@/lib/china/filters";
import type {
  ChinaCatalogFacets,
  ChinaCatalogFilters,
} from "@/lib/china/types";
import styles from "@/components/mobile-de/MobileDeCatalog.module.css";

function params(form: HTMLFormElement) {
  const query = new URLSearchParams();
  for (const [key, value] of new FormData(form))
    if (typeof value === "string" && value.trim()) query.set(key, value.trim());
  return query;
}
export function ChinaFilterForm({
  initial,
  total,
  filters,
  children,
  resetHref,
}: {
  initial: ChinaCatalogFacets;
  total: number;
  filters: ChinaCatalogFilters;
  children: ReactNode;
  resetHref: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, set] = useState({ facets: initial, total });
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const [values, select] = useState({
    brand: filters.brand || "",
    model: filters.model || "",
    fuel: filters.fuel || "",
    transmission: filters.transmission || "",
    drive: filters.drive || "",
    body_type: filters.bodyType || "",
    inspection: filters.inspectionReport || "",
  });
  const formRef = useRef<HTMLFormElement>(null);
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);
  function update(form: HTMLFormElement, field: string) {
    current.current?.abort();
    const ctrl = new AbortController();
    current.current = ctrl;
    const query = params(form);
    const next = { ...values };
    if (field === "brand" || field === "model") {
      for (const k of [
        "fuel",
        "transmission",
        "drive",
        "body_type",
        "inspection",
        ...(field === "brand" ? ["model"] : []),
      ])
        query.delete(k);
    }
    const electric = query.get("fuel") === "Электромобиль";
    for (const name of ["engine_min", "engine_max"])
      (form.elements.namedItem(name) as HTMLInputElement).disabled = electric;
    if (electric) {
      for (const name of ["engine_min", "engine_max"]) {
        (form.elements.namedItem(name) as HTMLInputElement).value = "";
        query.delete(name);
      }
    }
    for (const k of Object.keys(next) as (keyof typeof next)[])
      next[k] = query.get(k) || "";
    select(next);
    fail(false);
    if (!form.checkValidity()) {
      wait(false);
      return;
    }
    wait(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/catalog/china/models?" + query, {
          signal: ctrl.signal,
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!ctrl.signal.aborted) set(data);
      } catch {
        if (!ctrl.signal.aborted) fail(true);
      } finally {
        if (!ctrl.signal.aborted) wait(false);
      }
    }, 250);
    ctrl.signal.addEventListener("abort", () => clearTimeout(timer));
  }
  const f = state.facets;
  function field(
    key: keyof typeof values,
    label: string,
    items: ChinaCatalogFacets["brands"],
  ) {
    return (
      <label className={styles.field}>
        <span>{label}</span>
        <select
          name={key}
          value={values[key]}
          disabled={key === "model" && !values.brand}
          onChange={() => {}}
        >
          <option value="">
            {key === "model" && !values.brand
              ? "Сначала выберите марку"
              : "Все"}
          </option>
          {items.map(({ value, label, count }) => (
            <option key={value} value={value}>
              {label}
              {count ? " · " + count.toLocaleString("ru-RU") : ""}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <form
      ref={formRef}
      className={styles.filters}
      method="get"
      action="/catalog/china"
      aria-busy={busy || pending}
      onChange={(e) =>
        update(e.currentTarget, e.target.getAttribute("name") || "")
      }
      onSubmit={(e) => {
        e.preventDefault();
        const q = params(e.currentTarget);
        start(() => router.push("/catalog/china?" + q + "#china-listings"));
      }}
    >
      <div className={styles.filterHeading}>
        <span>
          <SlidersHorizontal size={17} />
          Фильтры
        </span>
        <Link
          href={resetHref}
          scroll={false}
          onClick={() => {
            current.current?.abort();
            formRef.current?.reset();
            formRef.current
              ?.querySelectorAll<HTMLInputElement>("input[name^=engine]")
              .forEach((input) => (input.disabled = false));
            select({
              brand: "",
              model: "",
              fuel: "",
              transmission: "",
              drive: "",
              body_type: "",
              inspection: "",
            });
            set({ facets: initial, total });
            wait(false);
            fail(false);
          }}
        >
          Сбросить
        </Link>
      </div>
      <div className={styles.dictionaryGrid}>
        {field("brand", "Марка", f.brands)}
        {field("model", "Модель", f.models)}
      </div>
      {children}
      <div className={styles.dictionaryGrid}>
        {field("fuel", "Тип двигателя", f.fuels)}
        {field("transmission", "Коробка передач", f.transmissions)}
        {field("drive", "Привод", f.drives)}
        {field("body_type", "Кузов", f.bodyTypes)}
      </div>
      {field(
        "inspection",
        "Отчёт осмотра",
        f.inspectionReports.map((item) => ({
          ...item,
          label:
            INSPECTION_FILTERS.find(([k]) => k === item.value)?.[1] ||
            item.label,
        })),
      )}
      {error && (
        <small>Проверьте диапазоны или примените фильтры повторно.</small>
      )}
      <button className={styles.submit} disabled={pending} type="submit">
        Показать автомобили{" "}
        {busy || error ? "" : "· " + state.total.toLocaleString("ru-RU")}{" "}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
