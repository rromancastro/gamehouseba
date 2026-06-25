import { Textura } from "../../components";
import Link from "next/link";
import { MdOutlineRemoveRedEye } from "react-icons/md";
import { useTranslations } from "next-intl";

export const EmpresasFourthSection = () => {
    const t = useTranslations('empresas.proposals');
    const buttons = useTranslations('common.buttons');
    const items = t.raw('items');

    return (
        <section id="empresasFourthSection">
            <h2>{t('title')}</h2>
            <div>
                <article>
                    <h3>{items[0].title} <span>{items[0].subtitle}</span></h3>
                    <div>
                        <p>{items[0].label}</p>
                        <ul>
                            {items[0].bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                        <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{buttons('consult')}</Link>
                        <Link download={true} href={'/empresas/Propuesta eventos corporativos - Game House 2026.pdf'}>{buttons('downloadPdf')} <svg width="15" height="16" viewBox="0 0 15 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0 14.3158H15V16H0V14.3158ZM8.33333 9.408L13.3925 4.29474L14.5708 5.48547L7.5 12.6316L0.429167 5.48632L1.6075 4.29474L6.66667 9.40884V0H8.33333V9.408Z" fill="white" />
                        </svg>
                        </Link>
                    </div>
                </article>


                <article>
                    <h3>{items[1].title} <span>{items[1].subtitle}</span></h3>
                    <div>
                        <p>{items[1].label}</p>
                        <ul>
                            {items[1].bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                        <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{buttons('consult')}</Link>
                        <Link download={true} href={'/empresas/Propuesta eventos corporativos - Game House 2026.pdf'}>{buttons('downloadPdf')} <svg width="15" height="16" viewBox="0 0 15 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0 14.3158H15V16H0V14.3158ZM8.33333 9.408L13.3925 4.29474L14.5708 5.48547L7.5 12.6316L0.429167 5.48632L1.6075 4.29474L6.66667 9.40884V0H8.33333V9.408Z" fill="white" />
                        </svg>
                        </Link>
                    </div>
                </article>


                <article>
                    <h3>{items[2].title} <span>{items[2].subtitle}</span></h3>
                    <div>
                        <p>{items[2].label}</p>
                        <ul>
                            {items[2].bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                        <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{buttons('consult')}</Link>
                        <Link download={true} href={'/empresas/Propuesta eventos corporativos - Game House 2026.pdf'}>{buttons('downloadPdf')} <svg width="15" height="16" viewBox="0 0 15 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0 14.3158H15V16H0V14.3158ZM8.33333 9.408L13.3925 4.29474L14.5708 5.48547L7.5 12.6316L0.429167 5.48632L1.6075 4.29474L6.66667 9.40884V0H8.33333V9.408Z" fill="white" />
                        </svg>
                        </Link>
                    </div>
                </article>


                <article>
                    <h3>{items[3].title.split('\n')[0]} <br /> {items[3].title.split('\n')[1]} <span>{items[3].subtitle}</span></h3>
                    <div>
                        <ul>
                            {items[3].bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                        <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{buttons('consult')}</Link>
                        <Link download={true} href={'/empresas/Propuesta eventos corporativos - Game House 2026.pdf'}>{buttons('downloadPdf')} <svg width="15" height="16" viewBox="0 0 15 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0 14.3158H15V16H0V14.3158ZM8.33333 9.408L13.3925 4.29474L14.5708 5.48547L7.5 12.6316L0.429167 5.48632L1.6075 4.29474L6.66667 9.40884V0H8.33333V9.408Z" fill="white" />
                        </svg>
                        </Link>
                    </div>
                </article>


                <article>
                    <h3>{items[4].title.split('\n')[0]} <br />{items[4].title.split('\n')[1]} <span>{items[4].subtitle}</span></h3>
                    <div>
                        <ul>
                            {items[4].bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                        <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{buttons('consult')}</Link>
                        <Link download={true} href={'/empresas/Propuesta eventos corporativos - Game House 2026.pdf'}>{buttons('downloadPdf')} <svg width="15" height="16" viewBox="0 0 15 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0 14.3158H15V16H0V14.3158ZM8.33333 9.408L13.3925 4.29474L14.5708 5.48547L7.5 12.6316L0.429167 5.48632L1.6075 4.29474L6.66667 9.40884V0H8.33333V9.408Z" fill="white" />
                        </svg>
                        </Link>
                    </div>
                </article>


                <article>
                    <h3>{items[5].title.split('\n')[0]} <br />{items[5].title.split('\n')[1]} <span>{items[5].subtitle}</span></h3>
                    <div>
                        <ul>
                            {items[5].bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                        </ul>
                        <Link target="_blank" href={'https://wa.me/5491153258977?text=Hola!'}>{buttons('consult')}</Link>
                        <Link download={true} href={'/empresas/Propuesta eventos corporativos - Game House 2026.pdf'}>{buttons('downloadPdf')} <svg width="15" height="16" viewBox="0 0 15 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M0 14.3158H15V16H0V14.3158ZM8.33333 9.408L13.3925 4.29474L14.5708 5.48547L7.5 12.6316L0.429167 5.48632L1.6075 4.29474L6.66667 9.40884V0H8.33333V9.408Z" fill="white" />
                        </svg>
                        </Link>
                    </div>
                </article>
            </div>
        </section>
    );
};
