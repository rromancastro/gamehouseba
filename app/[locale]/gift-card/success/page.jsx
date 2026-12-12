import "@/app/[locale]/sass/pages/gift-card.scss";
import Link from "next/link";
import { createGenerateNoIndexMetadata } from "@/app/lib/seo";
import { Navbar } from "../../components/Navbar";
import Image from "next/image";
import { GiftCardHeader } from "../../sections";
import { Suspense } from "react";
import { ConfirmGiftCardPayment } from "./ConfirmGiftCardPayment";

export const generateMetadata = createGenerateNoIndexMetadata("/gift-card/success");

export default function GiftCardSuccess() {
    return (
        <>
            <Navbar />
            <main id="main-content" tabIndex={-1}>
            <GiftCardHeader />
            <section id="giftCardComponent">
                <div id="giftCardComponentStep3">
                    <div>
                        <h3>FELICITACIONES <br/> compraste una <br/> gift card</h3>
                        <Suspense fallback={<p>Estamos confirmando tu gift card...</p>}>
                            <ConfirmGiftCardPayment />
                        </Suspense>
                        <Link href={'/'}>Volver al inicio</Link>
                    </div>
                    <Image src={'/gift-card/gift-card.png'} alt="imagen" width={1000} height={1000} />
                </div>
            </section>
            </main>
        </>
    );
}
