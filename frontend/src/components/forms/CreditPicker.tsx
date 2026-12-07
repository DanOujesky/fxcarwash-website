import { CREDIT_OPTIONS } from "../../constants/site";

type CreditPickerProps = {
  value: number;
  onChange: (value: number) => void;
  error?: string;
  name?: string;
};

/** Credit amount as a row of skewed chips (radio group). */
function CreditPicker({ value, onChange, error, name = "credit" }: CreditPickerProps) {
  return (
    <fieldset className={`field${error ? " has-error" : ""}`}>
      <legend className="field-legend">Výše kreditu</legend>
      <div className="chips">
        {CREDIT_OPTIONS.map((val) => (
          <label className="chip" key={val}>
            <input type="radio" name={name} value={val} checked={Number(value) === val} onChange={() => onChange(val)} />
            <span>{val.toLocaleString("cs-CZ")} Kč</span>
          </label>
        ))}
      </div>
      {error && <p className="field-error">{error}</p>}
    </fieldset>
  );
}

export default CreditPicker;
