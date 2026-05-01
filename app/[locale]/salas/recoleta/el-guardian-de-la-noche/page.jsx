import { FooterMini, Navbar} from "@/app/[locale]/components";
import { ElGuardianDeLaNocheComponent } from "@/app/[locale]/sections/salas/ElGuardianDeLaNocheComponent";

export default function ElGuardianDeLaNoche() {
    return <>
        <Navbar />
        <ElGuardianDeLaNocheComponent />
        <FooterMini />
    </>
}
