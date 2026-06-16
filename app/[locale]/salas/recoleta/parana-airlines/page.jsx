import { FooterMini, Navbar} from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { ParanaAirlinesComponent } from "@/app/[locale]/sections/salas/ParanaAirlinesComponent";

export const generateMetadata = createGenerateMetadata("/salas/recoleta/parana-airlines");

export default function ParanaAirlines() {
    return <>
        <Navbar />
        <ParanaAirlinesComponent />
        <FooterMini />
    </>
}
