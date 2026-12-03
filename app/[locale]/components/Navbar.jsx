"use client"
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PopUpComponent } from "./PopUpComponent";
import { getInternalPathname, localizeHref, switchLocaleHref } from "@/app/lib/routes";

export const Navbar = ({ roomKey }) => {
    const t = useTranslations('navbar');
    const locale = useLocale();
    const pathname = usePathname();
    const nextLocale = locale === 'es' ? 'en' : 'es';
    const languageButtonLabel = locale;
    const basePath = pathname.replace(/^\/(es|en)(?=\/|$)/, '') || '/';
    const internalPath = getInternalPathname(basePath, locale);
    const showWhatsapp = !roomKey && internalPath !== '/reservar/datos';
    const localizedPath = switchLocaleHref(pathname, locale, nextLocale);
    const withLocale = (path) => localizeHref(path, locale);
    const bookingHref = withLocale(roomKey ? `/reservar?sala=${encodeURIComponent(roomKey)}` : '/reservar');
    const isActive = (path) => internalPath === path || internalPath.startsWith(`${path}/`);

    //drop
    const [dropPath, setDropPath] = useState(null);
    const drop = dropPath === pathname;
    const setDrop = (nextDrop) => setDropPath(nextDrop ? pathname : null);

    //drop desktop
    const [dropDesktop, setDropDesktop] = useState(false);

    return <><nav>
        <Link href={withLocale('/')}>
            <Image src="/logo.png" alt={t('logoAlt')} width={119} height={44} />
        </Link>

        <div>
            <Link className="navLink" style={{ color: isActive('/salas') ? '#C6EF4C' : null, textDecoration: isActive('/salas') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/empresas') ? '4px' : '0px', transform: isActive('/salas') ? 'translateY(-2px)' : '0' }} href={withLocale('/salas')}>{t('link5')}</Link>
            <div className="navLink navLinkDiv">
                <p onClick={() => setDropDesktop(!dropDesktop)} style={{ color: isActive('/recoleta') || isActive('/palermo') ? '#C6EF4C' : null, textDecoration: isActive('/recoleta') || isActive('/palermo') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/recoleta') || isActive('/palermo') ? '4px' : '0px', transform: isActive('/recoleta') || isActive('/palermo') ? 'translateY(-2px)' : '0' }}>{t('link1')}</p>
                {dropDesktop && <div className="navLinkDivDrop">
                    <Link style={{ color: isActive('/recoleta') ? '#C6EF4C' : null, textDecoration: isActive('/recoleta') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/recoleta') ? '4px' : '0px', transform: isActive('/recoleta') ? 'translateY(-2px)' : '0' }} href={withLocale('/recoleta')}>{t('desktopRooms.recoleta')}</Link>
                    <Link style={{ color: isActive('/palermo') ? '#C6EF4C' : null, textDecoration: isActive('/palermo') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/palermo') ? '4px' : '0px', transform: isActive('/palermo') ? 'translateY(-2px)' : '0' }} href={withLocale('/palermo')}>{t('desktopRooms.palermo')} <svg width="25" height="25" viewBox="0 0 25 25" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M22.1395 12.49C22.1395 12.2688 22.0307 12.0743 21.8652 11.9523L21.8687 11.9463L19.5377 10.6005L20.8795 8.27652L20.875 8.27377C20.9173 8.17797 20.9365 8.07356 20.931 7.96898C20.9254 7.8644 20.8954 7.76258 20.8432 7.67177C20.7906 7.5811 20.7173 7.50411 20.6294 7.44704C20.5414 7.38996 20.4413 7.35441 20.337 7.34326V7.33677H17.645V4.65252H17.6395C17.6282 4.54839 17.5926 4.44838 17.5356 4.36057C17.4785 4.27275 17.4016 4.1996 17.311 4.14701C17.2201 4.0946 17.1181 4.06444 17.0132 4.05901C16.9084 4.05357 16.8038 4.07302 16.708 4.11576L16.7047 4.11002L14.3345 5.47851L13.022 3.20501L13.0172 3.20777C12.9554 3.12323 12.8746 3.05442 12.7813 3.00691C12.6879 2.9594 12.5847 2.93451 12.48 2.93427C12.2587 2.93427 12.064 3.04301 11.9422 3.20851L11.9362 3.20501L10.602 5.51601L8.3045 4.18951L8.30175 4.19427C8.20595 4.15196 8.10154 4.13279 7.99696 4.13831C7.89238 4.14383 7.79057 4.17387 7.69975 4.22601C7.60903 4.27864 7.532 4.3519 7.47488 4.43986C7.41776 4.52781 7.38217 4.62799 7.371 4.73227H7.36425V7.40077H4.71125V7.40602C4.60713 7.41728 4.50712 7.45288 4.4193 7.50995C4.33148 7.56701 4.25833 7.64394 4.20575 7.73452C4.15356 7.82542 4.12352 7.92733 4.11804 8.032C4.11257 8.13668 4.13183 8.24117 4.17425 8.33702L4.1685 8.34052L5.48 10.6123L3.1315 11.9683L3.13425 11.973C3.04971 12.0348 2.9809 12.1157 2.93339 12.209C2.88588 12.3023 2.86099 12.4055 2.86075 12.5103C2.86075 12.7315 2.9695 12.9263 3.135 13.048L3.1315 13.054L5.4625 14.3998L4.12075 16.7238L4.12525 16.7263C4.08295 16.8221 4.06378 16.9265 4.06929 17.0311C4.07481 17.1356 4.10485 17.2374 4.157 17.3283C4.20965 17.4189 4.28293 17.4959 4.37088 17.553C4.45883 17.6101 4.55899 17.6456 4.66325 17.6568V17.6635H7.355V20.3475H7.3605C7.3835 20.5515 7.49775 20.7425 7.689 20.853C7.77998 20.9052 7.882 20.9353 7.98676 20.9407C8.09153 20.9461 8.1961 20.9268 8.292 20.8843L8.29525 20.89L10.6655 19.5215L11.978 21.795L11.9827 21.7923C12.0446 21.8768 12.1254 21.9456 12.2187 21.9931C12.3121 22.0406 12.4153 22.0655 12.52 22.0658C12.7412 22.0658 12.936 21.957 13.0577 21.7918L13.0635 21.795L14.3977 19.484L16.6955 20.8105L16.6982 20.8058C16.794 20.8481 16.8985 20.8672 17.003 20.8617C17.1076 20.8562 17.2094 20.8262 17.3002 20.774C17.391 20.7214 17.468 20.6481 17.5251 20.5602C17.5822 20.4722 17.6178 20.372 17.629 20.2678H17.6357V17.5995H20.289V17.5943C20.3931 17.583 20.4931 17.5474 20.5809 17.4903C20.6688 17.4333 20.7419 17.3563 20.7945 17.2658C20.8467 17.1748 20.8768 17.0729 20.8823 16.9682C20.8877 16.8634 20.8685 16.7589 20.826 16.663L20.8317 16.6598L19.5202 14.388L21.8687 13.032L21.866 13.0273C21.9505 12.9654 22.0193 12.8846 22.0669 12.7913C22.1144 12.6979 22.1393 12.5947 22.1395 12.49ZM10.9287 15.3388L8.46725 14.2513L9.5535 16.1325L8.9395 16.487L7.274 13.6028L7.90525 13.238L10.2877 14.2785L9.2415 12.4665L9.85575 12.112L11.5207 14.9963L10.9287 15.3388ZM12.0917 14.6673L10.4265 11.7828L12.4677 10.6045L12.7797 11.145L11.3525 11.9688L11.702 12.5743L13.0987 11.768L13.4107 12.308L12.014 13.1148L12.3935 13.772L13.8207 12.9483L14.1327 13.4888L12.0917 14.6673ZM16.8182 11.9385L15.1687 10.25L15.8105 12.52L15.1577 12.897L12.6665 10.4898L13.354 10.0928L15.0635 11.8848L14.4092 9.48351L14.8892 9.20652L16.6375 10.9763L15.94 8.59976L16.6275 8.20277L17.4712 11.5618L16.8182 11.9385Z" fill="#FF9869" />
                    </svg>
                    </Link>
                </div>}
            </div>
            <Link className="navLink" style={{ color: isActive('/empresas') ? '#C6EF4C' : null, textDecoration: isActive('/empresas') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/empresas') ? '4px' : '0px', transform: isActive('/empresas') ? 'translateY(-2px)' : '0' }} href={withLocale('/empresas')}>{t('link2')}</Link>
            <Link className="navLink" style={{ color: isActive('/cumpleanios') ? '#C6EF4C' : null, textDecoration: isActive('/cumpleanios') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/cumpleanios') ? '4px' : '0px', transform: isActive('/cumpleanios') ? 'translateY(-2px)' : '0' }} href={withLocale('/cumpleanios')}>{t('link3')}</Link>
            <Link className="navLink" style={{ color: isActive('/precios') ? '#C6EF4C' : null, textDecoration: isActive('/precios') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/precios') ? '4px' : '0px', transform: isActive('/precios') ? 'translateY(-2px)' : '0' }} href={withLocale('/precios')}>{t('prices')}</Link>
            <Link className="navLink" style={{ color: isActive('/faq') ? '#C6EF4C' : null, textDecoration: isActive('/faq') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/faq') ? '4px' : '0px', transform: isActive('/faq') ? 'translateY(-2px)' : '0' }} href={withLocale('/faq')}>{t('link6')}</Link>
        </div>

        <div>
            <Link className="button-g" href={bookingHref}>{t('button')}</Link>
            <Link className="languageSwitcher" href={localizedPath} hrefLang={nextLocale}>
                {languageButtonLabel}
            </Link>
        </div>

        <div id="navDivMobile">
            <Link className="button-g" href={bookingHref}>{t('button')}</Link>
            <button onClick={() => setDrop(!drop)}>
                {!drop ? <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <rect width="40" height="40" rx="8" fill="white" />
                    <path d="M12 26C11.7167 26 11.4793 25.904 11.288 25.712C11.0967 25.52 11.0007 25.2827 11 25C10.9993 24.7173 11.0953 24.48 11.288 24.288C11.4807 24.096 11.718 24 12 24H28C28.2833 24 28.521 24.096 28.713 24.288C28.905 24.48 29.0007 24.7173 29 25C28.9993 25.2827 28.9033 25.5203 28.712 25.713C28.5207 25.9057 28.2833 26.0013 28 26H12ZM12 21C11.7167 21 11.4793 20.904 11.288 20.712C11.0967 20.52 11.0007 20.2827 11 20C10.9993 19.7173 11.0953 19.48 11.288 19.288C11.4807 19.096 11.718 19 12 19H28C28.2833 19 28.521 19.096 28.713 19.288C28.905 19.48 29.0007 19.7173 29 20C28.9993 20.2827 28.9033 20.5203 28.712 20.713C28.5207 20.9057 28.2833 21.0013 28 21H12ZM12 16C11.7167 16 11.4793 15.904 11.288 15.712C11.0967 15.52 11.0007 15.2827 11 15C10.9993 14.7173 11.0953 14.48 11.288 14.288C11.4807 14.096 11.718 14 12 14H28C28.2833 14 28.521 14.096 28.713 14.288C28.905 14.48 29.0007 14.7173 29 15C28.9993 15.2827 28.9033 15.5203 28.712 15.713C28.5207 15.9057 28.2833 16.0013 28 16H12Z" fill="black" />
                </svg>
                    :
                    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <rect width="40" height="40" rx="8" fill="white" />
                        <path d="M20 21.4L15.1 26.3C14.9167 26.4833 14.6834 26.575 14.4 26.575C14.1167 26.575 13.8834 26.4833 13.7 26.3C13.5167 26.1167 13.425 25.8833 13.425 25.6C13.425 25.3167 13.5167 25.0833 13.7 24.9L18.6 20L13.7 15.1C13.5167 14.9167 13.425 14.6833 13.425 14.4C13.425 14.1167 13.5167 13.8833 13.7 13.7C13.8834 13.5167 14.1167 13.425 14.4 13.425C14.6834 13.425 14.9167 13.5167 15.1 13.7L20 18.6L24.9 13.7C25.0834 13.5167 25.3167 13.425 25.6 13.425C25.8834 13.425 26.1167 13.5167 26.3 13.7C26.4834 13.8833 26.575 14.1167 26.575 14.4C26.575 14.6833 26.4834 14.9167 26.3 15.1L21.4 20L26.3 24.9C26.4834 25.0833 26.575 25.3167 26.575 25.6C26.575 25.8833 26.4834 26.1167 26.3 26.3C26.1167 26.4833 25.8834 26.575 25.6 26.575C25.3167 26.575 25.0834 26.4833 24.9 26.3L20 21.4Z" fill="black" />
                    </svg>}

            </button>
        </div>

        {showWhatsapp && <Link target="_blank" href={'https://wa.me/5491164990581?text=Hola!'} id="whatsapp" className={internalPath === '/reservar' ? 'whatsapp--booking' : undefined}>
            <svg width="40" height="41" viewBox="0 0 40 41" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M34.1709 5.96559C32.3278 4.06752 30.1327 2.56253 27.7136 1.53835C25.2945 0.514164 22.6997 -0.00873947 20.0804 0.000110485C9.10553 0.000110485 0.160804 9.12259 0.160804 20.3156C0.160804 23.903 1.08543 27.388 2.81407 30.463L0 41L10.5528 38.171C13.4673 39.7905 16.7437 40.6515 20.0804 40.6515C31.0553 40.6515 40 31.529 40 20.3361C40 14.9036 37.9296 9.79908 34.1709 5.96559ZM20.0804 37.2075C17.1055 37.2075 14.191 36.3875 11.6382 34.85L11.0352 34.481L4.76382 36.162L6.43216 29.93L6.03015 29.2945C4.37698 26.603 3.49935 23.4916 3.49749 20.3156C3.49749 11.0086 10.9347 3.4236 20.0603 3.4236C24.4824 3.4236 28.6432 5.1866 31.7588 8.38459C33.3017 9.9505 34.5245 11.8133 35.356 13.8649C36.1876 15.9165 36.6115 18.1161 36.603 20.3361C36.6432 29.643 29.206 37.2075 20.0804 37.2075ZM29.1658 24.5795C28.6633 24.3335 26.2111 23.1035 25.7688 22.9191C25.3065 22.7551 24.9849 22.673 24.6432 23.165C24.3015 23.6775 23.3568 24.8255 23.0754 25.1535C22.794 25.502 22.4925 25.543 21.9899 25.2765C21.4874 25.0305 19.8794 24.477 17.9899 22.7551C16.5025 21.4021 15.5176 19.7416 15.2161 19.2291C14.9347 18.7166 15.1759 18.4501 15.4372 18.1836C15.6583 17.9581 15.9397 17.5891 16.1809 17.3021C16.4221 17.0151 16.5226 16.7896 16.6834 16.4616C16.8442 16.1131 16.7638 15.8261 16.6432 15.5801C16.5226 15.3341 15.5176 12.8331 15.1156 11.8081C14.7136 10.8241 14.2915 10.9471 13.9899 10.9266H13.0251C12.6834 10.9266 12.1608 11.0496 11.6985 11.5621C11.2563 12.0746 9.96985 13.3046 9.96985 15.8056C9.96985 18.3066 11.7588 20.7256 12 21.0536C12.2412 21.4021 15.5176 26.527 20.5025 28.7205C21.6884 29.2535 22.6131 29.561 23.3367 29.7865C24.5226 30.176 25.608 30.1145 26.4724 29.9915C27.4372 29.848 29.4271 28.7615 29.8291 27.5725C30.2513 26.3835 30.2513 25.379 30.1105 25.1535C29.9698 24.928 29.6683 24.8255 29.1658 24.5795Z" fill="black" />
            </svg>
        </Link>}
    </nav>


        <div id="navDrop" style={{ display: drop ? 'flex' : 'none', opacity: drop ? 1 : 0, transition: 'opacity 0.5s' }}>
            <article>
                <Link className="navLink" style={{ color: isActive('/salas') ? '#C6EF4C' : null, textDecoration: isActive('/salas') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/empresas') ? '4px' : '0px', transform: isActive('/salas') ? 'translateY(-2px)' : '0' }} href={withLocale('/salas')}>{t('link5')}</Link>
                <Link style={{ color: isActive('/recoleta') ? '#C6EF4C' : null, textDecoration: isActive('/recoleta') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/recoleta') ? '4px' : '0px', transform: isActive('/recoleta') ? 'translateY(-2px)' : '0' }} href={withLocale('/recoleta')}>{t('mobileRooms.recoleta')}</Link>
                <Link style={{ color: isActive('/palermo') ? '#C6EF4C' : null, textDecoration: isActive('/palermo') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/palermo') ? '4px' : '0px', transform: isActive('/palermo') ? 'translateY(-2px)' : '0' }} href={withLocale('/palermo')}>{t('mobileRooms.palermo')} <svg width="25" height="25" viewBox="0 0 25 25" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.1395 12.49C22.1395 12.2688 22.0307 12.0743 21.8652 11.9523L21.8687 11.9463L19.5377 10.6005L20.8795 8.27652L20.875 8.27377C20.9173 8.17797 20.9365 8.07356 20.931 7.96898C20.9254 7.8644 20.8954 7.76258 20.8432 7.67177C20.7906 7.5811 20.7173 7.50411 20.6294 7.44704C20.5414 7.38996 20.4413 7.35441 20.337 7.34326V7.33677H17.645V4.65252H17.6395C17.6282 4.54839 17.5926 4.44838 17.5356 4.36057C17.4785 4.27275 17.4016 4.1996 17.311 4.14701C17.2201 4.0946 17.1181 4.06444 17.0132 4.05901C16.9084 4.05357 16.8038 4.07302 16.708 4.11576L16.7047 4.11002L14.3345 5.47851L13.022 3.20501L13.0172 3.20777C12.9554 3.12323 12.8746 3.05442 12.7813 3.00691C12.6879 2.9594 12.5847 2.93451 12.48 2.93427C12.2587 2.93427 12.064 3.04301 11.9422 3.20851L11.9362 3.20501L10.602 5.51601L8.3045 4.18951L8.30175 4.19427C8.20595 4.15196 8.10154 4.13279 7.99696 4.13831C7.89238 4.14383 7.79057 4.17387 7.69975 4.22601C7.60903 4.27864 7.532 4.3519 7.47488 4.43986C7.41776 4.52781 7.38217 4.62799 7.371 4.73227H7.36425V7.40077H4.71125V7.40602C4.60713 7.41728 4.50712 7.45288 4.4193 7.50995C4.33148 7.56701 4.25833 7.64394 4.20575 7.73452C4.15356 7.82542 4.12352 7.92733 4.11804 8.032C4.11257 8.13668 4.13183 8.24117 4.17425 8.33702L4.1685 8.34052L5.48 10.6123L3.1315 11.9683L3.13425 11.973C3.04971 12.0348 2.9809 12.1157 2.93339 12.209C2.88588 12.3023 2.86099 12.4055 2.86075 12.5103C2.86075 12.7315 2.9695 12.9263 3.135 13.048L3.1315 13.054L5.4625 14.3998L4.12075 16.7238L4.12525 16.7263C4.08295 16.8221 4.06378 16.9265 4.06929 17.0311C4.07481 17.1356 4.10485 17.2374 4.157 17.3283C4.20965 17.4189 4.28293 17.4959 4.37088 17.553C4.45883 17.6101 4.55899 17.6456 4.66325 17.6568V17.6635H7.355V20.3475H7.3605C7.3835 20.5515 7.49775 20.7425 7.689 20.853C7.77998 20.9052 7.882 20.9353 7.98676 20.9407C8.09153 20.9461 8.1961 20.9268 8.292 20.8843L8.29525 20.89L10.6655 19.5215L11.978 21.795L11.9827 21.7923C12.0446 21.8768 12.1254 21.9456 12.2187 21.9931C12.3121 22.0406 12.4153 22.0655 12.52 22.0658C12.7412 22.0658 12.936 21.957 13.0577 21.7918L13.0635 21.795L14.3977 19.484L16.6955 20.8105L16.6982 20.8058C16.794 20.8481 16.8985 20.8672 17.003 20.8617C17.1076 20.8562 17.2094 20.8262 17.3002 20.774C17.391 20.7214 17.468 20.6481 17.5251 20.5602C17.5822 20.4722 17.6178 20.372 17.629 20.2678H17.6357V17.5995H20.289V17.5943C20.3931 17.583 20.4931 17.5474 20.5809 17.4903C20.6688 17.4333 20.7419 17.3563 20.7945 17.2658C20.8467 17.1748 20.8768 17.0729 20.8823 16.9682C20.8877 16.8634 20.8685 16.7589 20.826 16.663L20.8317 16.6598L19.5202 14.388L21.8687 13.032L21.866 13.0273C21.9505 12.9654 22.0193 12.8846 22.0669 12.7913C22.1144 12.6979 22.1393 12.5947 22.1395 12.49ZM10.9287 15.3388L8.46725 14.2513L9.5535 16.1325L8.9395 16.487L7.274 13.6028L7.90525 13.238L10.2877 14.2785L9.2415 12.4665L9.85575 12.112L11.5207 14.9963L10.9287 15.3388ZM12.0917 14.6673L10.4265 11.7828L12.4677 10.6045L12.7797 11.145L11.3525 11.9688L11.702 12.5743L13.0987 11.768L13.4107 12.308L12.014 13.1148L12.3935 13.772L13.8207 12.9483L14.1327 13.4888L12.0917 14.6673ZM16.8182 11.9385L15.1687 10.25L15.8105 12.52L15.1577 12.897L12.6665 10.4898L13.354 10.0928L15.0635 11.8848L14.4092 9.48351L14.8892 9.20652L16.6375 10.9763L15.94 8.59976L16.6275 8.20277L17.4712 11.5618L16.8182 11.9385Z" fill="#FF9869" />
                </svg></Link>
                <Link style={{ color: isActive('/empresas') ? '#C6EF4C' : null, textDecoration: isActive('/empresas') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/empresas') ? '4px' : '0px', transform: isActive('/empresas') ? 'translateY(-2px)' : '0' }} href={withLocale('/empresas')}>{t('link2')}</Link>
                <Link style={{ color: isActive('/cumpleanios') ? '#C6EF4C' : null, textDecoration: isActive('/cumpleanios') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/cumpleanios') ? '4px' : '0px', transform: isActive('/cumpleanios') ? 'translateY(-2px)' : '0' }} href={withLocale('/cumpleanios')}>{t('link3')}</Link>
                <Link style={{ color: isActive('/precios') ? '#C6EF4C' : null, textDecoration: isActive('/precios') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/precios') ? '4px' : '0px', transform: isActive('/precios') ? 'translateY(-2px)' : '0' }} href={withLocale('/precios')}>{t('prices')}</Link>
                <Link className="navLink" style={{ color: isActive('/faq') ? '#C6EF4C' : null, textDecoration: isActive('/faq') ? 'underline 2px' : 'none', textUnderlineOffset: isActive('/faq') ? '4px' : '0px', transform: isActive('/faq') ? 'translateY(-2px)' : '0' }} href={withLocale('/faq')}>{t('link6')}</Link>
                <Link className="button-g" href={bookingHref}>{t('button')}</Link>
                <Link className="languageSwitcher" href={localizedPath} hrefLang={nextLocale}>
                    {languageButtonLabel}
                </Link>
            </article>
        </div>
    </>
}
