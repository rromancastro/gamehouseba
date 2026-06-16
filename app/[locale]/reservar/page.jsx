import { FooterMini, Navbar, TurneraComponent } from "../components";
import { createGenerateMetadata } from "@/app/lib/seo";

export const generateMetadata = createGenerateMetadata("/reservar");

export default function Reservar() {
    return <>
        <Navbar />
        <TurneraComponent />
        <FooterMini />
    </>
}
