import { FooterMini, Navbar } from "../../components";

export default function GiftCardSuccess() {
    return (
        <>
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
