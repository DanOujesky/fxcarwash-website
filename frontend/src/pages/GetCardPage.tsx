import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { newCardSchema, type NewCardInput } from "@shared/index";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import QuantityInput from "../components/QuantityInput";
import CreditPicker from "../components/forms/CreditPicker";
import type { OrderItem } from "../types/Order";
import { PRODUCT_ID } from "../constants/products";
import { formatCurrency } from "../utils/formater";

function GetCardPage() {
  const { user, loading } = useAuth();
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<NewCardInput>({
    resolver: zodResolver(newCardSchema),
    defaultValues: { shipping: undefined, quantity: 1, credit: 500 },
  });

  const shipping = watch("shipping");
  const credit = Number(watch("credit")) || 0;
  const quantity = Number(watch("quantity")) || 1;

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
  }, [loading, user, navigate]);

  if (loading || !user) return <PageLoader />;

  const onSubmit = (data: NewCardInput) => {
    const creditValue = Number(data.credit);
    const newOrderItem: OrderItem = {
      id: PRODUCT_ID.NEW_CARD,
      temp_id: crypto.randomUUID(),
      name: "Objednání nové F.X. karty",
      price: creditValue,
      delivery: true,
      shipping: data.shipping,
      quantity: Number(data.quantity),
      credit: creditValue,
    };
    addToCart(newOrderItem);
    showToast({ type: "success", title: "Přidáno do košíku", message: "Nová F.X. karta" });
    navigate("/kosik");
  };

  const bonus = user.discount ? Math.round(credit * (1 + user.discount / 100)) : null;

  return (
    <PageShell
      title="Objednat F.X. kartu"
      kicker="F.X. karty"
      heading="Nová karta"
      lead="Zvolte doručení, výši kreditu a počet karet. Karta je zdarma — platíte jen kredit."
      back={{ to: "/moje-karty", label: "Moje karty" }}
      width="mid"
    >
      <form className="panel-box reveal" onSubmit={handleSubmit(onSubmit)} noValidate>
        <fieldset className={`field${errors.shipping ? " has-error" : ""}`}>
          <legend className="field-legend">Způsob doručení</legend>
          <div className="choice-grid">
            <label className="choice">
              <input type="radio" value="cp" {...register("shipping")} />
              <span className="choice-box">
                <span className="choice-title">Česká pošta</span>
                <span className="choice-text">Doručení na Vaši adresu — zdarma.</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" value="op" {...register("shipping")} />
              <span className="choice-box">
                <span className="choice-title">Osobní převzetí</span>
                <span className="choice-text">V mycím centru Horní Bříza — zdarma.</span>
              </span>
            </label>
          </div>
          {errors.shipping?.message && <p className="field-error">{errors.shipping.message}</p>}
          {shipping === "op" && (
            <p className="field-hint">
              Osobní převzetí na adrese naší provozovny: K Černému mostu, 330 12 Horní Bříza. Jakmile bude Vaše karta
              připravena, kontaktujeme Vás telefonicky nebo e-mailem.
            </p>
          )}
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

        <div className="field" style={{ marginTop: 24 }}>
          <label htmlFor="qty">Počet karet</label>
          <Controller
            control={control}
            name="quantity"
            render={({ field }) => <QuantityInput value={field.value} onChange={field.onChange} label="Počet karet" />}
          />
          {errors.quantity?.message && <p className="field-error">{errors.quantity.message}</p>}
        </div>

        <hr className="panel-sep" />
        <div className="summary-total" style={{ marginBottom: 24 }}>
          <span>Celkem</span>
          <strong>{formatCurrency(credit * quantity)}</strong>
        </div>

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

export default GetCardPage;
