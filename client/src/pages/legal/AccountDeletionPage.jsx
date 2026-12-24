import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { useAuth } from "../../context/AuthContext";
import { ContactText, Dots, GuideText, LegalSeo, PageTitle, Section } from "./LegalParts";

const DELETION_TAB = "/account?tab=deletion";

export default function AccountDeletionPage() {
  const { t } = useTranslation("legal");
  const { user } = useAuth();
  const list = (key) => t(`deletion.${key}`, { returnObjects: true });
  // HLV và quản trị viên không tự xóa được, nên chỉ thấy phần gửi yêu cầu bên dưới.
  const canDelete = !user || user.role === "user";

  return (
    <main className="bg-white pt-[73px] text-dark 2xl:pt-20">
      <LegalSeo page="deletion" path="/xoa-tai-khoan/" />
      <div className="mx-auto flex max-w-[760px] flex-col gap-9 px-5 pb-12 pt-8 leading-[1.65] lg:gap-11 lg:pb-[88px] lg:pt-16">
        <header className="flex flex-col gap-3">
          <PageTitle>{t("deletion.title")}</PageTitle>
          <p className="text-[#4b5259]">{t("deletion.intro")}</p>
        </header>
        <Section id="app" title={t("deletion.app.title")}>
          <ol className="flex flex-col gap-3.5">
            {list("app.steps").map((step, index) => (
              <li key={step} className="flex gap-3">
                <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1a1a1a] text-[15px] font-semibold text-white">
                  {index + 1}
                </span>
                <span className="pt-[3px]"><Trans t={t} i18nKey={`deletion.app.steps.${index}`} components={{ b: <strong /> }} /></span>
              </li>
            ))}
          </ol>
        </Section>
        {canDelete && (
          <Section id="web" title={t("deletion.web.title")}>
            <p>{t("deletion.web.text")}</p>
            <Link
              to={user ? DELETION_TAB : "/login"}
              state={user ? undefined : { from: DELETION_TAB }}
              className="flex min-h-13 items-center justify-center rounded-[10px] bg-[#c74200] px-6 py-2.5 text-center font-semibold text-white transition-colors hover:bg-[#9c3400] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none sm:self-start"
            >
              {t(user ? "deletion.web.open" : "deletion.web.login")}
            </Link>
          </Section>
        )}
        <Section id="help" title={t("deletion.help.title")}>
          <ContactText name="deletion.help.text" />
        </Section>
        <Section id="deleted" title={t("deletion.deleted.title")}>
          <Dots items={list("deleted.items")} />
          <p>{t("deletion.deleted.note")}</p>
        </Section>
        <Section id="kept" title={t("deletion.kept.title")}>
          <p><GuideText name="deletion.kept.text" to="/quyen-rieng-tu/" /></p>
        </Section>
      </div>
    </main>
  );
}
