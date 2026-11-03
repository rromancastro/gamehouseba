import "@/app/[locale]/sass/pages/home.scss";
import { Footer } from "./components/Footer";
import { Navbar } from "./components/Navbar";
import { Textura } from "./components/Textura";
import { buildFaqPageJsonLd, buildPalermoLocalBusinessJsonLd, buildRecoletaLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { HomeEigthSection, HomeFifthSection, HomeFourthSection, HomeHeader, HomeSecondSection, HomeSeventhSection, HomeSixthSection, HomeThirdSection } from "./sections";

export const generateMetadata = createGenerateMetadata("/");

export default async function Home({ params }) {
  const { locale } = await params;
  const messages = getLocaleMessages(locale);
  const faqItems = messages.home.eighthSection.items;

  return (<>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(buildFaqPageJsonLd(faqItems)),
      }}
    />
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(buildRecoletaLocalBusinessJsonLd()),
      }}
    />
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(buildPalermoLocalBusinessJsonLd()),
      }}
    />
    <Navbar />
    <HomeHeader />
    <HomeSecondSection />
    <HomeThirdSection />
    <HomeFourthSection />
    <HomeFifthSection />
    <HomeSixthSection />
    <HomeSeventhSection />
    <HomeEigthSection />
    <Footer />
  </>)
}
