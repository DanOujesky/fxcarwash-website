import { Fragment } from "react";

type CartPhaseDisplayProps = {
  phaseNumber: number;
  delivery?: boolean;
};

const STEPS = ["Košík", "Doprava", "Souhrn"];

function CartPhaseDisplay({ phaseNumber }: CartPhaseDisplayProps) {
  return (
    <ol className="steps" aria-label="Postup objednávky">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const state = phaseNumber === n ? " is-active" : phaseNumber > n ? " is-done" : "";
        return (
          <Fragment key={label}>
            {i > 0 && <li className={`step-line${phaseNumber >= n ? " is-done" : ""}`} aria-hidden="true"></li>}
            <li className={`step${state}`} aria-current={phaseNumber === n ? "step" : undefined}>
              <span className="step-n">{n}</span>
              <span className="step-label">{label}</span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

export default CartPhaseDisplay;
