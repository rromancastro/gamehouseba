import "./sass/pages/homeRedesign.scss";
import { Navbar } from "./components/Navbar";
import { buildPalermoLocalBusinessJsonLd, buildRecoletaLocalBusinessJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { HomeRedesign } from "./sections/homeRedesign/HomeRedesign";
import {getVenueHoursForRender} from '@/app/lib/publicVenueHours';

export const generateMetadata = createGenerateMetadata("/");

export default async function Home() {
  const hours = await getVenueHoursForRender();
  return (<>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(buildRecoletaLocalBusinessJsonLd(hours)),
      }}
    />
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(buildPalermoLocalBusinessJsonLd(hours)),
      }}
    />
    <Navbar />
    <HomeRedesign />
  </>)
}
