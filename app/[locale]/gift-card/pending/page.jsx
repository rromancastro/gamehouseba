import Link from "next/link";
import Image from "next/image";
import { FooterMini, Navbar } from "../../components";

export default function GiftCardPending() {
    return (
        <>
            <Navbar />
            <section id="giftCardComponent">
                <div id="giftCardComponentStep3">
                    <div>
                        <h3>el pago se <br/> encuentra <br/> en proceso</h3>
                        <Link href={'/'}>Volver al inicio</Link>
                    </div>
                    <Image src={'/gift-card/gift-card.png'} alt="imagen" width={1000} height={1000} />
                </div>
            </section>
            <FooterMini />
        </>
    );
}
