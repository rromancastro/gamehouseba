import { FooterMini, Navbar} from "@/app/[locale]/components";
import { OperacionMedellinComponent } from "@/app/[locale]/sections/salas/OperacionMedellinComponent";

export default function OperacionMedellin() {
    return <>
        <Navbar />
        <OperacionMedellinComponent />
        <FooterMini />
    </>
}
