import Image from "next/image";
import { useTranslations } from "next-intl";

export const EmpresasThirdSection = () => {
    const t = useTranslations('empresas.trusted');
    const alts = t.raw('logosAlt');
    const logos = [
        { src: "/empresas/naranja.png", alt: alts[0], width: 120, height: 42 },
        { src: "/empresas/ypf.png", alt: alts[1], width: 120, height: 30 },
        { src: "/empresas/rappi.png", alt: alts[2], width: 120, height: 50 },
        { src: "/empresas/johnson.png", alt: alts[3], width: 264, height: 48 },
        { src: "/empresas/superville.png", alt: alts[4], width: 120, height: 80 },
        { src: "/empresas/andina.png", alt: alts[5], width: 258, height: 48 },
        { src: "/empresas/bancociudad.png", alt: alts[6], width: 247, height: 48 },
    ];

    return (
        <section id="empresasThirdSection">
            <h2>{t('title')}</h2>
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
