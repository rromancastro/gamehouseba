import Link from "next/link";
import { FooterMini, Navbar } from "../../components";

export default function GiftCardPending() {
    return (
        <>
            <Navbar />
            <main style={{ minHeight: "70vh", padding: "160px 24px 80px", textAlign: "center" }}>
                <h1>Pago pendiente</h1>
                <p>Mercado Pago todavia esta procesando la operacion. Te avisaremos cuando se confirme.</p>
                <Link href="/gift-card">Volver a Gift Card</Link>
            </main>
            <FooterMini />
        </>
    );
}
