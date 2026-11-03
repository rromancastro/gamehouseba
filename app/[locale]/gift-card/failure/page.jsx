import "@/app/[locale]/sass/pages/gift-card.scss";
import Link from "next/link";
import Image from "next/image";
import { createGenerateNoIndexMetadata } from "@/app/lib/seo";
import { FooterMini } from "../../components/FooterMini";
import { Navbar } from "../../components/Navbar";
import { GiftCardHeader } from "../../sections";

export const generateMetadata = createGenerateNoIndexMetadata("/gift-card/failure");

export default function GiftCardFailure() {
    return (
        <>            <GiftCardHeader />
        
            <Navbar />
            <section id="giftCardComponent">
                <div id="giftCardComponentStep3">
                    <div>
                        <h3>el pago fue <br/> rechazado :( <br/> intenta de nuevo</h3>
                        <Link href={'/'}>Volver al inicio</Link>
                    </div>
                    <Image src={'/gift-card/gift-card.png'} alt="imagen" width={1000} height={1000} />
                </div>
            </section>
            <FooterMini />
        </>
    );
}
