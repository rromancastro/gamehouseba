import Image from "next/image";
import { RiDownloadLine } from "react-icons/ri";

export const EmpresasFifthSection = () => {
    return (
        <section id="empresasFifthSection">
            <article>
                <Image src={'/empresas/vector.png'} alt="imagen de Vector" width={500} height={500} />
                <div>
                    <h3>ASí de fácil</h3>
                    <p><span>1.</span>Llegan y los organizamos en equipos</p>
                    <p><span>2.</span>Cada grupo juega una sala distinta (60 min en simultáneo)</p>
                    <p><span>3.</span>Después, espacio para comer y relajarse</p>
                    <p><span>4.</span>Elegís cuánto tiempo quedarte: de 45 min a 2,5 hs</p>
                    <p><b>Descargá el pdf para ver más</b></p>
                    <a href="">Descargar PDF <RiDownloadLine /></a>
                </div>
            </article>
        </section>
    );
};
