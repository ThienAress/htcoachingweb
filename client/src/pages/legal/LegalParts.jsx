import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import SEO from "../../components/SEO";
import { SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_HREF } from "../../config/contact";

const link =
  "rounded-sm font-semibold text-[#c74200] underline underline-offset-[3px] hover:text-[#9c3400] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

const heading = "font-sans font-bold normal-case text-balance text-dark";

/** Câu có email và số điện thoại nhận yêu cầu. */
export function ContactText({ name }) {
  const { t } = useTranslation("legal");
  return (
    <p>
      <Trans
        t={t}
        i18nKey={name}
        values={{ email: SUPPORT_EMAIL, phone: SUPPORT_PHONE }}
        components={{
          email: <a href={`mailto:${SUPPORT_EMAIL}`} className={`${link} break-words`} />,
          phone: <a href={SUPPORT_PHONE_HREF} className={`${link} whitespace-nowrap`} />,
        }}
      />
    </p>
  );
}

/** Câu có liên kết sang trang còn lại. */
export function GuideText({ name, to }) {
  const { t } = useTranslation("legal");
  return <Trans t={t} i18nKey={name} components={{ guide: <Link to={to} className={link} /> }} />;
}

export function PageTitle({ children }) {
  return <h1 className={`${heading} text-[34px] leading-[1.2] tracking-[-0.01em] lg:text-[46px]`}>{children}</h1>;
}

export function LegalSeo({ page, path }) {
  const { t, i18n } = useTranslation("legal");
  const title = t(`${page}.seo_title`);
  const description = t(`${page}.seo_description`);
  return (
    <SEO
      title={title}
      description={description}
      canonical={path}
      jsonLd={{
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: title,
        description,
        url: `https://htcoachingweb.io.vn${path}`,
        inLanguage: i18n.language === "en" ? "en" : "vi",
      }}
    />
  );
}

export function Section({ id, title, children }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex flex-col gap-4">
      <h2 id={`${id}-title`} className={`${heading} text-[22px] leading-[1.3] lg:text-2xl`}>{title}</h2>
      {children}
    </section>
  );
}

export function Rows({ rows }) {
  return (
    <dl className="border-b border-gray-200">
      {rows.map(([name, detail]) => (
        <div key={name} className="flex flex-col gap-0.5 border-t border-gray-200 py-3.5 lg:flex-row lg:gap-7">
          <dt className="font-semibold lg:w-[210px] lg:shrink-0">{name}</dt>
          <dd className="m-0 text-[#4b5259]">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Dots({ items, className = "" }) {
  return (
    <ul className={`flex flex-col gap-2.5 ${className}`}>
      {items.map((item, index) => (
        <li key={index} className="relative pl-5 before:absolute before:left-0 before:top-[10px] before:size-[7px] before:rounded-full before:bg-primary">
          {item}
        </li>
      ))}
    </ul>
  );
}
