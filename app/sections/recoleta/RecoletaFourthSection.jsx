import Image from "next/image";
import Link from "next/link";

export const RecoletaFourthSection = () => {
    return (
        <section id="recoletaFourthSection">
            <Image src="/recoleta/casa.png" alt="Casa" width={653} height={566} />
            <div>
                <h3>Como reservar</h3>
                <p><span>1.</span>Elegí sede y salao</p>
                <p><span>2.</span>Seleccioná fecha y horario</p>
                <p><span>3.</span>Indicá jugadores</p>
                <p><span>4.</span>Confirmá sin seña (pagás en el local)</p>
                <p><span>5.</span>Recibís info por mail + WhatsApp previo</p>
                <p><span>6.</span>Venís y jugás</p>
                <Link href={'/'} className="button-a">Ver turnos disponibles</Link>
                <p>Reservás en 1 minuto</p>
            </div>
        </section>
    );
};
