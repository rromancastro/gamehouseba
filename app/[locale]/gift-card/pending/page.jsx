import "@/app/[locale]/sass/pages/gift-card.scss";
import Link from "next/link";
import Image from "next/image";
import { createGenerateNoIndexMetadata } from "@/app/lib/seo";
import { Navbar } from "../../components/Navbar";
import { GiftCardHeader } from "../../sections";

export const generateMetadata = createGenerateNoIndexMetadata("/gift-card/pending");

export default function GiftCardPending() {
    return (
        <>
        
            <Navbar />
            <main id="main-content" tabIndex={-1}>
            <GiftCardHeader />
            <section id="giftCardComponent">
                <div id="giftCardComponentStep3">
                    <div>
                        <h3>el pago se <br/> encuentra <br/> en proceso</h3>
                        <Link href={'/'}>Volver al inicio</Link>
                    </div>
                    <Image src={'/gift-card/gift-card.png'} alt="imagen" width={1000} height={1000} />
                </div>
            </section>
            </main>
        </>
    );
}
