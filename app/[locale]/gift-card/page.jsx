import "@/app/[locale]/sass/pages/gift-card.scss";
import { FooterMini } from "../components/FooterMini";
import { GiftCardComponent } from "../components/GiftCardComponent";
import { Navbar } from "../components/Navbar";
import { createGenerateMetadata } from "@/app/lib/seo";
import { GiftCardHeader } from "../sections";

export const generateMetadata = createGenerateMetadata("/gift-card");

export default function GiftCard() {
    return <>
        <Navbar />
        <GiftCardHeader />
        <GiftCardComponent />
        <FooterMini />
    </>
}
