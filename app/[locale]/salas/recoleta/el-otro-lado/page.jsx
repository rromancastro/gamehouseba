import { FooterMini, Navbar} from "@/app/[locale]/components";
import { ElOtroLadoComponent } from "@/app/[locale]/sections/salas/ElOtroLadoComponent";

export default function ElOtroLado() {
    return <>
        <Navbar />
        <ElOtroLadoComponent />
        <FooterMini />
    </>
}
