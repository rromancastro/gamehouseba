import Image from "next/image";

export const EmpresasThirdSection = () => {
    const logos = [
        { src: "/empresas/naranja.png", alt: "Logo de Naranja", width: 120, height: 42 },
        { src: "/empresas/ypf.png", alt: "Logo de YPF", width: 120, height: 30 },
        { src: "/empresas/rappi.png", alt: "Logo de Rappi", width: 120, height: 50 },
        { src: "/empresas/johnson.png", alt: "Logo de Johnson", width: 264, height: 48 },
        { src: "/empresas/superville.png", alt: "Logo de Supervielle", width: 120, height: 80 },
        { src: "/empresas/andina.png", alt: "Logo de Andina", width: 258, height: 48 },
        { src: "/empresas/bancociudad.png", alt: "Logo de Banco Ciudad", width: 247, height: 48 },
    ];

    return (
        <section id="empresasThirdSection">
            <h2>Confiaron <br /> en nosotros</h2>
            <div className="empresas-carousel">
                <div className="empresas-carousel__track">
                    {[...logos, ...logos].map((logo, index) => (
                        <Image
                            key={`${logo.src}-${index}`}
                            src={logo.src}
                            alt={logo.alt}
                            width={logo.width}
                            height={logo.height}
                            aria-hidden={index >= logos.length}
                        />
                    ))}
                </div>
            </div>
        </section>
    );
};
