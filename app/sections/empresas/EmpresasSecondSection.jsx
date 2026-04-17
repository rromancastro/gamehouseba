import { Textura } from "@/app/components";

export const EmpresasSecondSection = () => {

    return (
        <section id="empresasSecondSection">
            <h2>ya organizamos eventos <br /> para más de 1000 empresas</h2>
            <div>
                <article>
                    <h3>espacio <br /> exclusivo</h3>
                </article>
                <article>
                    <h3>atención <br /> personalizada</h3>
                </article>
                <article>
                    <Textura autoplay={false} select={'curvas-verde-aqua'} />
                    <h3>producto <br /> premium</h3>
                </article>
                <article>
                    <h3>respondemos <br /> en el día</h3>
                </article>
            </div>
        </section>
    );
};
