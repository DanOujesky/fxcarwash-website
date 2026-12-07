import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { addCreditSchema, type AddCreditInput } from "@shared/index";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import CustomCard from "../components/CustomCard";
import CreditPicker from "../components/forms/CreditPicker";
import type { OrderItem } from "../types/Order";
import { PRODUCT_ID } from "../constants/products";

function GetCreditPage() {
  const { user, loading } = useAuth();
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<AddCreditInput>({
    resolver: zodResolver(addCreditSchema),
    defaultValues: { cardNumber: "", credit: 500 },
  });

  const selectedCardNumber = watch("cardNumber");
  const credit = Number(watch("credit")) || 0;

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
    if (user && user.cards.length < 1) navigate("/moje-karty", { replace: true });
  }, [loading, user, navigate]);

  if (loading || !user) return <PageLoader />;

  const onSubmit = (data: AddCreditInput) => {
    const creditValue = Number(data.credit);
    const orderItem: OrderItem = {
      id: PRODUCT_ID.ADD_CREDIT,
      temp_id: crypto.randomUUID(),
      name: "Dobití kreditu na F.X. kartu",
      price: creditValue,
      delivery: false,
      cardNumber: data.cardNumber,
      credit: creditValue,
    };
    addToCart(orderItem);
    showToast({ type: "success", title: "Přidáno do košíku", message: `Dobití karty č. ${data.cardNumber}` });
    navigate("/kosik");
  };

  const cards = [...user.cards].sort((a, b) => Number(a.number) - Number(b.number));
  const bonus = user.discount ? Math.round(credit * (1 + user.discount / 100)) : null;

  return (
    <PageShell
      title="Dobít kredit"
      kicker="F.X. karty"
      heading="Dobití kreditu"
      lead="Vyberte kartu a částku. Kredit připíšeme ihned po úspěšné platbě."
      back={{ to: "/moje-karty", label: "Moje karty" }}
      width="mid"
    >
      <form className="panel-box reveal" onSubmit={handleSubmit(onSubmit)} noValidate>
        <fieldset className={`field${errors.cardNumber ? " has-error" : ""}`}>
          <legend className="field-legend">Karta</legend>
          <div className="fxcards">
            {cards.map((card) => (
              <CustomCard
                key={card.id}
                number={card.number}
                credit={card.credit}
                isSelected={selectedCardNumber === card.number}
                onSelect={() => setValue("cardNumber", card.number, { shouldValidate: true })}
              />
            ))}
          </div>
          <input type="hidden" {...register("cardNumber")} />
          {errors.cardNumber?.message && <p className="field-error">{errors.cardNumber.message}</p>}
        </fieldset>

        <Controller
          control={control}
          name="credit"
          render={({ field }) => <CreditPicker value={field.value} onChange={field.onChange} error={errors.credit?.message} />}
        />
        {bonus !== null && (
          <p className="bonus-line">
            Věrnostní bonus {user.discount} % — na kartu Vám připíšeme <strong>{bonus.toLocaleString("cs-CZ")} kreditů</strong>.
          </p>
        )}

        <hr className="panel-sep" />
        <div className="actions">
          <button className="btn btn-white" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Přidávám…" : "Přidat do košíku"} <span aria-hidden="true">→</span>
          </button>
          <Link className="btn btn-ghost" to="/moje-karty">
            Zpět
          </Link>
        </div>
      </form>
    </PageShell>
  );
}

export default GetCreditPage;
