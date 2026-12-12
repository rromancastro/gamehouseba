import "./sass/pages/homeRedesign.scss";
import { Navbar } from "./components/Navbar";
import { buildPalermoLocalBusinessJsonLd, buildRecoletaLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { HomeRedesign } from "./sections/homeRedesign/HomeRedesign";

export const generateMetadata = createGenerateMetadata("/");

export default function Home() {
  return (<>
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
    <HomeRedesign />
  </>)
}
