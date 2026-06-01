import Link from "next/link";
import { FooterMini, Navbar } from "../../components";

export default function GiftCardFailure() {
    return (
        <>
            <Navbar />
            <main style={{ minHeight: "70vh", padding: "160px 24px 80px", textAlign: "center" }}>
                <h1>No pudimos confirmar el pago</h1>
                <p>La operacion fue rechazada o cancelada. Podes intentar nuevamente desde la gift card.</p>
                <Link href="/gift-card">Intentar de nuevo</Link>
            </main>
            <FooterMini />
        </>
    );
}
