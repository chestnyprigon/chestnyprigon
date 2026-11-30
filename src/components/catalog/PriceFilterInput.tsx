"use client";

import { useRef } from "react";
import { formatCurrencyInput, parseCurrencyInput } from "@/lib/format/currency-input";

type Props = {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  name?: string;
  "aria-invalid"?: boolean;
};

export function PriceFilterInput({ value, onChange, ...props }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  return <input
    {...props}
    ref={inputRef}
    type="text"
    inputMode="decimal"
    autoComplete="off"
    value={formatCurrencyInput(value)}
    onChange={(event) => {
      const input = event.currentTarget;
      const raw = parseCurrencyInput(input.value);
      const prefix = input.value.slice(0, input.selectionStart ?? input.value.length);
      const cursorDigits = (prefix.match(/\d/g) || []).length;
      const cursorAfterDecimal = /[,.]/.test(prefix);
      onChange(raw);
      requestAnimationFrame(() => {
        const node = inputRef.current;
        if (!node) return;
        let position = 0;
        let digits = 0;
        const formatted = formatCurrencyInput(raw);
        while (position < formatted.length && digits < cursorDigits) {
          if (/\d/.test(formatted[position]!)) digits += 1;
          position += 1;
        }
        if (cursorAfterDecimal && formatted[position] === ",") position += 1;
        node.setSelectionRange(position, position);
      });
    }}
  />;
}
