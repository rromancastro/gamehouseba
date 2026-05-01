import { FooterMini, Navbar} from "@/app/[locale]/components";
import { LaGranEstafaComponent } from "@/app/[locale]/sections/salas/LaGranEstafaComponent";

export default function LaGranEstafa() {
    return <>
        <Navbar />
        <LaGranEstafaComponent />
        <FooterMini />
    </>
}
