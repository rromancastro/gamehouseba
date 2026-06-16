import { FooterMini, Navbar} from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { ElGuardianDeLaNocheComponent } from "@/app/[locale]/sections/salas/ElGuardianDeLaNocheComponent";

export const generateMetadata = createGenerateMetadata("/salas/recoleta/el-guardian-de-la-noche");

export default function ElGuardianDeLaNoche() {
    return <>
        <Navbar />
        <ElGuardianDeLaNocheComponent />
        <FooterMini />
    </>
}
