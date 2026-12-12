import "@/app/[locale]/sass/pages/gift-card.scss";
import { GiftCardComponent } from "../components/GiftCardComponent";
import { Navbar } from "../components/Navbar";
import { createGenerateMetadata } from "@/app/lib/seo";
import { GiftCardHeader } from "../sections";

export const generateMetadata = createGenerateMetadata("/gift-card");

export default function GiftCard() {
    return <>
        <Navbar />
        <main id="main-content" tabIndex={-1}>
        <GiftCardHeader />
        <GiftCardComponent />
        </main>
    </>
}
