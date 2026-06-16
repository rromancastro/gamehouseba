import { Footer, Navbar, Textura } from "./components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { HomeEigthSection, HomeFifthSection, HomeFourthSection, HomeHeader, HomeSecondSection, HomeSeventhSection, HomeSixthSection, HomeThirdSection } from "./sections";

export const generateMetadata = createGenerateMetadata("/");

export default function Home() {
  return (<>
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
