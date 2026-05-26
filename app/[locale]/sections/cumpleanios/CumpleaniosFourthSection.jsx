import Image from "next/image";
import Link from "next/link";
import { GoDotFill } from "react-icons/go";
import { useTranslations } from "next-intl";

export const CumpleaniosFourthSection = () => {
    const t = useTranslations('cumpleanios.experience');
    const description = t.raw('description');
    const bullets = t.raw('bullets');

    return (
        <section id="cumpleaniosFourthSection">
            <Image src={'/cumpleanios/reloj.png'} alt={t('imageAlt')} width={500} height={500} />
            <div>
                <h2>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h2>
                <p>{description.before} <b>{description.bold}</b> {description.after}</p>
                <p>{t('mission')}</p>

                <p><b>{t('dynamicTitle')}</b></p>
                <p><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5 10C7.76142 10 10 7.76144 10 5.00001C10 2.23858 7.76142 0 5 0C2.23858 0 0 2.23858 0 5.00001C0 7.76144 2.23858 10 5 10Z" fill="url(#paint0_radial_491_5841)" />
                    <defs>
                        <radialGradient id="paint0_radial_491_5841" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(5 5) scale(5)">
                            <stop stopColor="#C6EF4C" />
                            <stop offset="1" stopColor="#00E1A6" />
                        </radialGradient>
                    </defs>
                </svg>
                    {bullets[0].before} <b>{bullets[0].bold}</b></p>
                <p><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5 10C7.76142 10 10 7.76144 10 5.00001C10 2.23858 7.76142 0 5 0C2.23858 0 0 2.23858 0 5.00001C0 7.76144 2.23858 10 5 10Z" fill="url(#paint0_radial_491_5841)" />
                    <defs>
                        <radialGradient id="paint0_radial_491_5841" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(5 5) scale(5)">
                            <stop stopColor="#C6EF4C" />
                            <stop offset="1" stopColor="#00E1A6" />
                        </radialGradient>
                    </defs>
                </svg>
                    {bullets[1].before} <b>{bullets[1].bold}</b></p>
                <p><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5 10C7.76142 10 10 7.76144 10 5.00001C10 2.23858 7.76142 0 5 0C2.23858 0 0 2.23858 0 5.00001C0 7.76144 2.23858 10 5 10Z" fill="url(#paint0_radial_491_5841)" />
                    <defs>
                        <radialGradient id="paint0_radial_491_5841" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(5 5) scale(5)">
                            <stop stopColor="#C6EF4C" />
                            <stop offset="1" stopColor="#00E1A6" />
                        </radialGradient>
                    </defs>
                </svg>
                    {bullets[2].before} <b>{bullets[2].bold}</b></p>
                <p>
                    <svg width="6" height="16" viewBox="0 0 6 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M1.34737 10.3981L1.24211 9.74022C1.03158 8.36089 0.842105 6.89667 0.694737 5.34757C0.526316 3.79847 0.463158 2.01595 0.463158 0H5.53684C5.53684 2.01595 5.45263 3.79847 5.30526 5.32635C5.13684 6.85423 4.96842 8.31845 4.75789 9.719L4.65263 10.3981H1.34737ZM0.715789 14.8331C0.231579 14.5148 0 13.9843 0 13.2204C0 11.8411 0.989474 11.1408 2.98947 11.1408C4.98947 11.1408 6 11.8411 6 13.2204C6 13.9843 5.74737 14.5148 5.26316 14.8331C4.75789 15.1515 4 15.3 2.98947 15.3C1.93684 15.3 1.17895 15.1515 0.715789 14.8331Z" fill="#FF9869" />
                    </svg>

                    <b>{t('warning')}</b>
                </p>
                <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{t('button')}</Link>
            </div>
        </section>
    );
};
