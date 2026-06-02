import Link from "next/link";
import { FooterMini, Navbar } from "../../components";
import Image from "next/image";
import { GiftCardHeader } from "../../sections";

export default function GiftCardSuccess() {
    return (
        <>
            <GiftCardHeader />
            <Navbar />
            <section id="giftCardComponent">
                <div id="giftCardComponentStep3">
                    <div>
                        <h3>FELICITACIONES <br/> compraste una <br/> gift card</h3>
                        <Link href={'/'}>Volver al inicio</Link>
                    </div>
                    <Image src={'/gift-card/gift-card.png'} alt="imagen" width={1000} height={1000} />
                </div>
            </section>
            <FooterMini />
        </>
    );
}
