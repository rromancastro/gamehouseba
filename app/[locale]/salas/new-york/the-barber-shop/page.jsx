import { FooterMini, Navbar } from "@/app/[locale]/components";
import { createGenerateMetadata } from "@/app/lib/seo";
import { TheBarberShopComponent } from "@/app/[locale]/sections/salas/TheBarberShopComponent";

export const generateMetadata = createGenerateMetadata("/salas/new-york/the-barber-shop");

export default function TheBarberShop() {
    return <>
        <Navbar />
        <TheBarberShopComponent />
        <FooterMini />
    </>
}
