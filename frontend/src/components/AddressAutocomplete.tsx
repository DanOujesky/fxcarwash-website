import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { FieldError } from "react-hook-form";

export interface MapySuggestion {
  name: string;
  zip?: string;
  location?: string;
  label?: string;
}

interface AddressAutocompleteProps {
  onAddressSelect?: (address: MapySuggestion) => void;
  onChange?: (value: string) => void;
  error?: FieldError;
  initialValue?: string;
  id?: string;
  label?: string;
  white?: boolean;
}

const API_KEY = import.meta.env.VITE_MAPY_API_KEY as string;

function AddressAutocomplete({
  onAddressSelect,
  error,
  initialValue,
  onChange,
  id = "address",
  label = "Ulice a číslo popisné",
}: AddressAutocompleteProps) {
  const [inputValue, setInputValue] = useState(initialValue || "");
  const [suggestions, setSuggestions] = useState<MapySuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);
  const reqId = useRef(0);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initialValue !== undefined) setInputValue(initialValue);
  }, [initialValue]);

  // close the list on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setSuggestions([]);
    };
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, []);

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setInputValue(value);
    onChange?.(value);
    setActive(-1);

    if (debounce.current) clearTimeout(debounce.current);
    if (value.length <= 2 || !API_KEY) {
      setSuggestions([]);
      return;
    }
    debounce.current = setTimeout(async () => {
      const mine = ++reqId.current;
      try {
        const response = await fetch(
          `https://api.mapy.cz/v1/suggest?query=${encodeURIComponent(value)}&lang=cs&limit=6&type=regional.address&apikey=${API_KEY}`,
        );
        const data = await response.json();
        if (mine === reqId.current) setSuggestions(data.items || []);
      } catch (err) {
        console.error("Chyba při načítání adres:", err);
      }
    }, 220);
  };

  const selectAddress = (item: MapySuggestion) => {
    setInputValue(item.name);
    setSuggestions([]);
    setActive(-1);
    onChange?.(item.name);
    onAddressSelect?.(item);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!suggestions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1));
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      selectAddress(suggestions[active]);
    } else if (e.key === "Escape") {
      setSuggestions([]);
    }
  };

  return (
    <div className={`field${error ? " has-error" : ""}`} ref={wrapRef} style={{ position: "relative" }}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        autoComplete="street-address"
        value={inputValue}
        onChange={handleInputChange}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={suggestions.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-invalid={!!error}
      />
      {suggestions.length > 0 && (
        <ul className="suggest" id={`${id}-list`} role="listbox">
          {suggestions.map((item, index) => (
            <li
              key={`${item.name}-${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? "is-active" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                selectAddress(item);
              }}
            >
              <div className="suggest-name">{item.name}</div>
              {item.location && <div className="suggest-label">{item.location}</div>}
            </li>
          ))}
        </ul>
      )}
      {error?.message && <p className="field-error">{error.message}</p>}
    </div>
  );
}

export default AddressAutocomplete;
