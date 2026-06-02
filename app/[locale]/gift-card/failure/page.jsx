import Link from "next/link";
import Image from "next/image";
import { FooterMini, Navbar } from "../../components";
import { GiftCardHeader } from "../../sections";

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
