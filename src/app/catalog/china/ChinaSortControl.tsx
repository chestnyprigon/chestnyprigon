'use client';

import type { ChangeEvent } from 'react';

type ChinaSortControlProps = {
  className: string;
  selected?: string;
  options: readonly (readonly [string, string])[];
  preservedParams: readonly (readonly [string, string])[];
};

export function ChinaSortControl({ className, selected, options, preservedParams }: ChinaSortControlProps) {
  const submitOnChange = (event: ChangeEvent<HTMLSelectElement>) => {
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <form action="/catalog/china" method="get" className={className}>
      {preservedParams.map(([key, value]) => (
        <input key={key} type="hidden" name={key} value={value} />
      ))}
      <label htmlFor="china-sort">Сортировка</label>
      <select id="china-sort" name="sort" defaultValue={selected ?? 'newest'} onChange={submitOnChange}>
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </form>
  );
}
