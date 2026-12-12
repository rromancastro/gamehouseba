import "@/app/[locale]/sass/pages/privacy-policy.scss";
import { useTranslations } from "next-intl";
import { createGenerateMetadata } from "@/app/lib/seo";
import { Navbar } from "../components/Navbar";

export const generateMetadata = createGenerateMetadata("/politicas-de-privacidad");

export default function PrivacyPolicyPage() {
    const t = useTranslations("privacyPolicy");
    const sections = t.raw("sections");

    return (
        <>
            <main id="privacyPolicyPage">
        <span className="skipTarget" id="main-content" tabIndex={-1} />
                <section>
                    <header>
                        <p>{t("eyebrow")}</p>
                        <h1>{t("title")}</h1>
                        <p>{t("lastUpdated")}</p>
                        <p>{t("intro")}</p>
                    </header>

                    <div>
                        {sections.map((section, index) => (
                            <article key={section.title}>
                                <h2>
                                    <span>{String(index + 1).padStart(2, "0")}</span>
                                    {section.title}
                                </h2>

                                {section.paragraphs?.map((paragraph) => (
                                    <p key={paragraph}>{paragraph}</p>
                                ))}

                                {section.items && (
                                    <ul>
                                        {section.items.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                )}
                            </article>
                        ))}
                    </div>

                    <footer>
                        <p>{t("closing")}</p>
                    </footer>
                </section>
            </main>
        </>
    );
}
