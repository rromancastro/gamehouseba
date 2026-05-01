import { FooterMini, Navbar} from "@/app/[locale]/components";
import { ParanaAirlinesComponent } from "@/app/[locale]/sections/salas/ParanaAirlinesComponent";

export default function ParanaAirlines() {
    return <>
        <Navbar />
        <ParanaAirlinesComponent />
        <FooterMini />
    </>
}
