import { FooterMini, Navbar} from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { ElOtroLadoComponent } from "@/app/[locale]/sections/salas/ElOtroLadoComponent";

export const generateMetadata = createGenerateMetadata("/salas/recoleta/el-otro-lado");

export default function ElOtroLado() {
    return <>
        <Navbar />
        <ElOtroLadoComponent />
        <FooterMini />
    </>
}
