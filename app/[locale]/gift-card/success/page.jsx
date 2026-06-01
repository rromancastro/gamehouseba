import Link from "next/link";
import { FooterMini, Navbar } from "../../components";

export default function GiftCardSuccess() {
    return (
        <>
            <Navbar />
            <main style={{ minHeight: "70vh", padding: "160px 24px 80px", textAlign: "center" }}>
                <h1>Pago aprobado</h1>
                <p>Recibimos tu pago. Te vamos a contactar para coordinar la entrega de la gift card.</p>
                <Link href="/gift-card">Volver a Gift Card</Link>
            </main>
            <FooterMini />
        </>
    );
}
