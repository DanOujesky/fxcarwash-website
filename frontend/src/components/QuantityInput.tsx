import type { ChangeEvent, MouseEvent } from "react";

interface QuantityInputProps {
  value: number;
  onChange: (val: number) => void;
  /** Compact variant used inside cart rows. */
  small?: boolean;
  min?: number;
  max?: number;
  label?: string;
}

function QuantityInput({ value, onChange, small, min = 1, max = 100, label = "Počet" }: QuantityInputProps) {
  const step = (delta: number) => (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const next = value + delta;
    if (next >= min && next <= max) onChange(next);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const n = parseInt(e.target.value, 10);
    if (isNaN(n)) return onChange(min);
    onChange(Math.max(min, Math.min(max, n)));
  };

  return (
    <div className={`qty${small ? " qty--sm" : ""}`} role="group" aria-label={label}>
      <button type="button" onClick={step(-1)} disabled={value <= min} aria-label="Ubrat">
        −
      </button>
      <input type="number" inputMode="numeric" min={min} max={max} value={value} onChange={handleChange} aria-label={label} />
      <button type="button" onClick={step(1)} disabled={value >= max} aria-label="Přidat">
        +
      </button>
    </div>
  );
}

export default QuantityInput;
