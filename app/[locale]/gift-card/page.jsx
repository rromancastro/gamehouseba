import { FooterMini, GiftCardComponent, Navbar } from "../components";
import { GiftCardHeader } from "../sections";

export default function GiftCard() {
    return <>
        <Navbar />
        <GiftCardHeader />
        <GiftCardComponent />
        <FooterMini />
    </>
}