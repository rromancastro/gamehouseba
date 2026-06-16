import { FooterMini, Navbar} from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { OperacionMedellinComponent } from "@/app/[locale]/sections/salas/OperacionMedellinComponent";

export const generateMetadata = createGenerateMetadata("/salas/recoleta/operacion-medellin");

export default function OperacionMedellin() {
    return <>
        <Navbar />
        <OperacionMedellinComponent />
        <FooterMini />
    </>
}
