import { FooterMini, Navbar } from "@/app/[locale]/components";
import { TheBarberShopComponent } from "@/app/[locale]/sections/salas/TheBarberShopComponent";

export default function TheBarberShop() {
    return <>
        <Navbar />
        <TheBarberShopComponent />
        <FooterMini />
    </>
}