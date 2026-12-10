'use client';

import { useRouter } from 'next/navigation';

type ChinaSortControlProps = {
  className: string;
  selected?: string;
  options: readonly (readonly [string, string])[];
  preservedParams: readonly (readonly [string, string])[];
};

export function ChinaSortControl({ className, selected, options, preservedParams }: ChinaSortControlProps) {
  const router = useRouter();

  return (
    <div className={className}>
      <label htmlFor="china-sort">Сортировка</label>
      <select id="china-sort" name="sort" key={selected} defaultValue={selected ?? 'newest'} onChange={(event) => {
        const params = new URLSearchParams(preservedParams.map(([key, value]) => [key, value]));
        params.set("sort", event.target.value);
        router.push(`/catalog/china?${params}`, { scroll: false });
      }}>
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </div>
  );
}
