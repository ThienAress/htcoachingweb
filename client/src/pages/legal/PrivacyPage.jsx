import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { ContactText, Dots, GuideText, LegalSeo, PageTitle, Rows, Section } from "./LegalParts";

const SECTIONS = ["collect", "use", "share", "keep", "rights", "contact"];

/** Mục đang đọc, để tô đậm trong mục lục trên màn rộng. */
function useCurrentSection() {
  const [current, setCurrent] = useState(SECTIONS[0]);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.find((item) => item.isIntersecting);
      if (entry) setCurrent(entry.target.id);
    }, { rootMargin: "-15% 0px -70% 0px" });
    SECTIONS.forEach((id) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, []);
  return current;
}

function Contents() {
  const { t } = useTranslation("legal");
  const current = useCurrentSection();
  return (
    <nav aria-label={t("privacy.toc")} className="sticky top-28 hidden self-start border-l border-gray-200 lg:block">
      <ul>
        {SECTIONS.map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current === id ? "location" : undefined}
              className={`relative flex min-h-11 items-center pl-4 text-[15px] hover:text-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                current === id
                  ? "font-semibold text-dark before:absolute before:inset-y-1 before:-left-0.5 before:w-[3px] before:rounded-full before:bg-primary"
                  : "font-medium text-[#4b5259]"
              }`}
            >
              {t(`privacy.${id}.title`)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function PrivacyPage() {
  const { t } = useTranslation("legal");
  const list = (key) => t(`privacy.${key}`, { returnObjects: true });

  return (
    <main className="bg-white pt-[73px] text-dark 2xl:pt-20">
      <LegalSeo page="privacy" path="/quyen-rieng-tu/" />
      <div className="mx-auto grid max-w-[1166px] gap-x-[88px] px-5 pb-12 pt-8 lg:grid-cols-[230px_minmax(0,720px)] lg:px-16 lg:pb-[88px] lg:pt-16">
        <Contents />
        <div className="flex min-w-0 flex-col gap-9 leading-[1.65] lg:gap-11">
          <header className="flex flex-col gap-3">
            <PageTitle>{t("privacy.title")}</PageTitle>
            <p className="text-sm text-[#5b6269]">{t("privacy.updated")}</p>
            <p className="text-[#4b5259]">{t("privacy.intro")}</p>
          </header>
          <Dots items={list("summary")} className="rounded-2xl bg-[#fff1e8] p-5" />
          <Section id="collect" title={t("privacy.collect.title")}><Rows rows={list("collect.rows")} /></Section>
          <Section id="use" title={t("privacy.use.title")}>
            <Dots items={list("use.items")} />
            <p>{t("privacy.use.note")}</p>
          </Section>
          <Section id="share" title={t("privacy.share.title")}>
            <p>{t("privacy.share.intro")}</p>
            <Rows rows={list("share.rows")} />
          </Section>
          <Section id="keep" title={t("privacy.keep.title")}><Rows rows={list("keep.rows")} /></Section>
          <Section id="rights" title={t("privacy.rights.title")}>
            <Dots items={[
              ...list("rights.items"),
              <GuideText key="delete" name="privacy.rights.delete" to="/xoa-tai-khoan/" />,
            ]} />
            <p>{t("privacy.rights.note")}</p>
          </Section>
          <Section id="contact" title={t("privacy.contact.title")}>
            <ContactText name="privacy.contact.text" />
          </Section>
        </div>
      </div>
    </main>
  );
}
