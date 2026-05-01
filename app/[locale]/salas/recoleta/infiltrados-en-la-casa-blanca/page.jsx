import { FooterMini, Navbar} from "@/app/[locale]/components";
import { InfiltradosComponent } from "@/app/[locale]/sections/salas/InfiltradosComponent";

export default function Infiltrados() {
    return <>
        <Navbar />
        <InfiltradosComponent />
        <FooterMini />
    </>
}
