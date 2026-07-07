import { Footer, Navbar, Textura } from "./components";
import { buildFaqPageJsonLd, buildPalermoLocalBusinessJsonLd, buildRecoletaLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { HomeEigthSection, HomeFifthSection, HomeFourthSection, HomeHeader, HomeSecondSection, HomeSeventhSection, HomeSixthSection, HomeThirdSection } from "./sections";

export const generateMetadata = createGenerateMetadata("/");

export default async function Home({ params }) {
  const { locale } = await params;
  const messages = (await import(`../../messages/${locale}.json`)).default;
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
