import { FooterMini, Navbar} from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { InfiltradosComponent } from "@/app/[locale]/sections/salas/InfiltradosComponent";

export const generateMetadata = createGenerateMetadata("/salas/recoleta/infiltrados-en-la-casa-blanca");

export default function Infiltrados() {
    return <>
        <Navbar />
        <InfiltradosComponent />
        <FooterMini />
    </>
}
