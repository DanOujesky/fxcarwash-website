import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import ScrollChrome from "./ScrollChrome";
import { ArrowLeftIcon } from "../Icons";
import { usePageTitle } from "../../hooks/usePageTitle";

type PageShellProps = {
  /** Browser tab title (without the brand suffix). */
  title?: string;
  /** Small uppercase line above the heading. */
  kicker?: string;
  /** Big display heading; omit to render no page head. */
  heading?: ReactNode;
  lead?: ReactNode;
  back?: { to: string; label: string };
  /** Width of the content column. */
  width?: "narrow" | "mid" | "wide";
  /** Extra content rendered inside the page head (e.g. checkout steps). */
  headExtra?: ReactNode;
  children: ReactNode;
};

function PageShell({ title, kicker, heading, lead, back, width = "wide", headExtra, children }: PageShellProps) {
  usePageTitle(title ?? (typeof heading === "string" ? heading : undefined));
  const widthClass = width === "narrow" ? " w-narrow" : width === "mid" ? " w-mid" : "";

  return (
    <div className="page">
      <a className="skip-link" href="#obsah">
        Přeskočit na obsah
      </a>
      <ScrollChrome />
      <SiteHeader variant="solid" />
      <main className="page-main" id="obsah">
        <div className={`container page-body${widthClass}`}>
          {(heading || back) && (
            <header className="page-head">
              {back && (
                <Link to={back.to} className="page-back">
                  <ArrowLeftIcon />
                  <span>{back.label}</span>
                </Link>
              )}
              {kicker && <p className="page-kicker">{kicker}</p>}
              {heading && <h1 className="page-title">{heading}</h1>}
              {lead && <p className="page-lead">{lead}</p>}
              {headExtra}
            </header>
          )}
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export default PageShell;
