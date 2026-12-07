import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { deliverySchema, type DeliveryInput } from "@shared/index";
import { useAuth } from "../hooks/useAuth";
import { useCart } from "../context/CartContext";
import PageShell from "../components/layout/PageShell";
import PageLoader from "../components/PageLoader";
import CartPhaseDisplay from "../components/CartPhaseDisplay";
import AddressAutocomplete, { type MapySuggestion } from "../components/AddressAutocomplete";
import OrderSummary from "../components/OrderSummary";
import { Field } from "../components/forms/Field";
import type { Order } from "../types/Order";
import type { User } from "../context/AuthContext";

function readOrder(): Partial<Order> | null {
  try {
    const s = localStorage.getItem("order");
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}

const defaultsFrom = (order: Partial<Order> | null, user: User | null): DeliveryInput => ({
  phone: order?.phone || user?.phone || "",
  address: order?.address || user?.address || "",
  zipCode: order?.zipCode || user?.zipCode || "",
  city: order?.city || user?.city || "",
  country: order?.country || user?.country || "Česká republika",
  isCompany: !!order?.companyName,
  companyName: order?.companyName || user?.companyName || "",
  companyDIC: order?.companyDIC || user?.companyDIC || "",
  companyICO: order?.companyICO || user?.companyICO || "",
  companyAddress: order?.companyAddress || user?.companyAddress || "",
  companyCity: order?.companyCity || user?.companyCity || "",
  companyZipCode: order?.companyZipCode || user?.companyZipCode || "",
});

function DeliveryPage() {
  const { user, loading } = useAuth();
  const { cart, totalPrice } = useCart();
  const navigate = useNavigate();
  const order = useRef(readOrder()).current;

  const {
    register,
    handleSubmit,
    setValue,
    control,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DeliveryInput>({
    resolver: zodResolver(deliverySchema),
    defaultValues: defaultsFrom(order, user),
  });

  const isCompany = watch("isCompany");

  // the user may resolve after the first render (direct page load) — prefill from the profile then
  const prefilled = useRef(!!user);
  useEffect(() => {
    if (user && !prefilled.current) {
      prefilled.current = true;
      reset(defaultsFrom(order, user));
    }
  }, [user, order, reset]);

  useEffect(() => {
    if (!loading && !user) navigate("/login", { replace: true });
    else if (!loading && cart.length === 0) navigate("/kosik", { replace: true });
  }, [loading, user, navigate, cart]);

  if (loading || !user) return <PageLoader />;

  const handleAddressSelect = (fullAddress: MapySuggestion) => {
    setValue("address", fullAddress.name, { shouldValidate: true });
    setValue("zipCode", fullAddress.zip || "", { shouldValidate: true });
    if (fullAddress.location) {
      const parts = fullAddress.location.split(",").map((p) => p.trim());
      if (parts.length > 1) {
        setValue("city", parts[0], { shouldValidate: true });
        setValue("country", parts[parts.length - 1], { shouldValidate: true });
      }
    }
  };

  const onSubmit = (data: DeliveryInput) => {
    const newOrder: Order = {
      ...(order as Order),
      id: crypto.randomUUID(),
      items: cart.map((item) => ({ ...item, quantity: item.quantity ?? 1 })),
      price: totalPrice,
      email: user.email,
      phone: data.phone,
      address: data.address,
      city: data.city,
      zipCode: data.zipCode,
      country: data.country,
      companyName: isCompany ? data.companyName : undefined,
      companyICO: isCompany ? data.companyICO : undefined,
      companyDIC: isCompany ? data.companyDIC : undefined,
      companyAddress: isCompany ? data.companyAddress : undefined,
      companyCity: isCompany ? data.companyCity : undefined,
      companyZipCode: isCompany ? data.companyZipCode : undefined,
    };
    localStorage.setItem("order", JSON.stringify(newOrder));
    navigate("/souhrn", { state: { order: newOrder } });
  };

  return (
    <PageShell
      title="Doprava a fakturace"
      kicker="Objednávka"
      heading="Doprava a fakturace"
      back={{ to: "/kosik", label: "Zpět do košíku" }}
      headExtra={<CartPhaseDisplay phaseNumber={2} />}
    >
      <form className="checkout-grid" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="panel-box reveal">
          <h2 className="panel-title">Doručovací údaje</h2>
          <p className="panel-sub">Na tuto adresu pošleme karty a vystavíme daňový doklad.</p>

          <Field label="Telefon" type="tel" autoComplete="tel" inputMode="tel" error={errors.phone?.message} {...register("phone")} />

          <Controller
            control={control}
            name="address"
            render={({ field: { onChange, value } }) => (
              <AddressAutocomplete
                id="address"
                onAddressSelect={(addr) => {
                  handleAddressSelect(addr);
                  onChange(addr.name);
                }}
                onChange={onChange}
                initialValue={value}
                error={errors.address}
              />
            )}
          />

          <div className="field-row">
            <Field label="Město" autoComplete="address-level2" error={errors.city?.message} {...register("city")} />
            <Field label="PSČ" autoComplete="postal-code" inputMode="numeric" error={errors.zipCode?.message} {...register("zipCode")} />
          </div>
          <Field label="Stát" autoComplete="country-name" error={errors.country?.message} {...register("country")} />

          <label className="check" style={{ marginTop: 8 }}>
            <input type="checkbox" {...register("isCompany")} />
            <span>
              <strong>Nakupuji na firmu</strong> — doplním IČO a fakturační údaje
            </span>
          </label>

          {isCompany && (
            <>
              <hr className="panel-sep" />
              <h2 className="panel-title">Firemní údaje</h2>
              <Field label="Název firmy" autoComplete="organization" error={errors.companyName?.message} {...register("companyName")} />
              <div className="field-row">
                <Field label="IČO" inputMode="numeric" error={errors.companyICO?.message} {...register("companyICO")} />
                <Field label="DIČ" error={errors.companyDIC?.message} {...register("companyDIC")} />
              </div>
              <Field label="Adresa firmy" error={errors.companyAddress?.message} {...register("companyAddress")} />
              <div className="field-row">
                <Field label="Město" error={errors.companyCity?.message} {...register("companyCity")} />
                <Field label="PSČ" inputMode="numeric" error={errors.companyZipCode?.message} {...register("companyZipCode")} />
              </div>
            </>
          )}
        </div>

        <OrderSummary totalPrice={totalPrice}>
          <div className="actions actions--stack">
            <button type="submit" className="btn btn-white" disabled={isSubmitting}>
              {isSubmitting ? "Zpracovávám…" : "Pokračovat k souhrnu"} <span aria-hidden="true">→</span>
            </button>
            <Link to="/kosik" className="btn btn-ghost">
              Zpět
            </Link>
          </div>
        </OrderSummary>
      </form>
    </PageShell>
  );
}

export default DeliveryPage;
