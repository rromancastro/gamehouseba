import Image from "next/image";
import Link from "next/link";
import { GoDotFill } from "react-icons/go";

export const CumpleaniosFourthSection = () => {
    return (
        <section id="cumpleaniosFourthSection">
            <Image src={'/cumpleanios/reloj.png'} alt="reloj" width={500} height={500} />
            <div>
                <h2>¿Qué es esta <br /> experiencia?</h2>
                <p>Durante <b>60 minutos</b> vas a formar parte de una misión inmersiva donde vos y tu equipo seran los protagonistas.</p>
                <p>¿La misión? resolver los enigmas a tiempo.</p>

                <p><b>Dinámica del Juego</b></p>
                <p><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5 10C7.76142 10 10 7.76144 10 5.00001C10 2.23858 7.76142 0 5 0C2.23858 0 0 2.23858 0 5.00001C0 7.76144 2.23858 10 5 10Z" fill="url(#paint0_radial_491_5841)" />
                    <defs>
                        <radialGradient id="paint0_radial_491_5841" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(5 5) scale(5)">
                            <stop stopColor="#C6EF4C" />
                            <stop offset="1" stopColor="#00E1A6" />
                        </radialGradient>
                    </defs>
                </svg>
                    Contamos con <b>6 salas de escape diferentes.</b></p>
                <p><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5 10C7.76142 10 10 7.76144 10 5.00001C10 2.23858 7.76142 0 5 0C2.23858 0 0 2.23858 0 5.00001C0 7.76144 2.23858 10 5 10Z" fill="url(#paint0_radial_491_5841)" />
                    <defs>
                        <radialGradient id="paint0_radial_491_5841" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(5 5) scale(5)">
                            <stop stopColor="#C6EF4C" />
                            <stop offset="1" stopColor="#00E1A6" />
                        </radialGradient>
                    </defs>
                </svg>
                    Los jugadores se dividen en <b>equipos de 5, 6 u 8 personas.</b></p>
                <p><svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M5 10C7.76142 10 10 7.76144 10 5.00001C10 2.23858 7.76142 0 5 0C2.23858 0 0 2.23858 0 5.00001C0 7.76144 2.23858 10 5 10Z" fill="url(#paint0_radial_491_5841)" />
                    <defs>
                        <radialGradient id="paint0_radial_491_5841" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(5 5) scale(5)">
                            <stop stopColor="#C6EF4C" />
                            <stop offset="1" stopColor="#00E1A6" />
                        </radialGradient>
                    </defs>
                </svg>
                    Cada grupo juega <b>una temática distinta a la misma vez.</b></p>
                <p>
                    <svg width="6" height="16" viewBox="0 0 6 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M1.34737 10.3981L1.24211 9.74022C1.03158 8.36089 0.842105 6.89667 0.694737 5.34757C0.526316 3.79847 0.463158 2.01595 0.463158 0H5.53684C5.53684 2.01595 5.45263 3.79847 5.30526 5.32635C5.13684 6.85423 4.96842 8.31845 4.75789 9.719L4.65263 10.3981H1.34737ZM0.715789 14.8331C0.231579 14.5148 0 13.9843 0 13.2204C0 11.8411 0.989474 11.1408 2.98947 11.1408C4.98947 11.1408 6 11.8411 6 13.2204C6 13.9843 5.74737 14.5148 5.26316 14.8331C4.75789 15.1515 4 15.3 2.98947 15.3C1.93684 15.3 1.17895 15.1515 0.715789 14.8331Z" fill="#FF9869" />
                    </svg>

                    <b>Eso sí: ¡no se puede usar el celular!</b>
                </p>
                <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>Escribinos por WhatsApp</Link>
            </div>
        </section>
    );
};