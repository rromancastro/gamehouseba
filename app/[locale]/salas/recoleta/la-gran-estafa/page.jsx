import { FooterMini, Navbar} from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { LaGranEstafaComponent } from "@/app/[locale]/sections/salas/LaGranEstafaComponent";

export const generateMetadata = createGenerateMetadata("/salas/recoleta/la-gran-estafa");

export default function LaGranEstafa() {
    return <>
        <Navbar />
        <LaGranEstafaComponent />
        <FooterMini />
    </>
}
