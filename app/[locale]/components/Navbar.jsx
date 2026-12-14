"use client";

import {useLocale, useTranslations} from 'next-intl';
import Image from 'next/image';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useCallback, useEffect, useRef, useState} from 'react';
import {FaWhatsapp} from 'react-icons/fa';
import {PiArrowRightBold, PiCaretDownBold, PiMapPinFill} from 'react-icons/pi';
import {getInternalPathname, localizeHref, switchLocaleHref} from '@/app/lib/routes';
import {redesignedRooms} from '../sections/homeRedesign/content';
import {birthdayWhatsApp, trackBirthdayWhatsApp} from '@/app/lib/birthdayModel.mjs';

const recoletaOrder = ['elOtroLado', 'infiltrados', 'laGranEstafa', 'operacionMedellin', 'guardian', 'paranaAirlines'];

export const Navbar = ({roomKey}) => {
    const t = useTranslations('navbar');
    const roomText = useTranslations('rooms');
    const locale = useLocale();
    const pathname = usePathname();
    const nextLocale = locale === 'es' ? 'en' : 'es';
    const languageButtonLabel = nextLocale === 'en' ? 'En' : 'Es';
    const basePath = pathname.replace(/^\/(es|en)(?=\/|$)/, '') || '/';
    const internalPath = getInternalPathname(basePath, locale);
    const showBookingButton = internalPath !== '/reservar/datos';
    const showWhatsapp = !roomKey && showBookingButton;
    const localizedPath = switchLocaleHref(pathname, locale, nextLocale);
    const withLocale = path => localizeHref(path, locale);
    const isBirthday = internalPath === '/cumpleanios';
    const bookingHref = isBirthday ? '#consulta-cumple' : withLocale(roomKey ? '/reservar?sala=' + encodeURIComponent(roomKey) : '/reservar');
    const bookingLabel = isBirthday ? (locale === 'es' ? 'Consultar fecha' : 'Check a date') : t('button');
    const whatsappHref = isBirthday ? birthdayWhatsApp({locale}) : 'https://wa.me/5491164990581?text=Hola!';
    const onWhatsapp = source => { if (isBirthday) trackBirthdayWhatsApp('unspecified', source); };
    const isActive = path => internalPath === path || internalPath.startsWith(path + '/');
    const roomList = roomText.raw('list');
    const navigationRef = useRef(null);
    const toggleRef = useRef(null);
    const hoverCloseTimer = useRef(null);
    const [desktopPath, setDesktopPath] = useState(null);
    const [desktopHoverPath, setDesktopHoverPath] = useState(null);
    const desktopOpen = desktopPath === pathname || desktopHoverPath === pathname;
    const [dropPath, setDropPath] = useState(null);
    const drop = dropPath === pathname;
    const setDrop = next => setDropPath(next ? pathname : null);
    const closeDesktop = useCallback(() => {
        clearTimeout(hoverCloseTimer.current);
        setDesktopPath(null);
        setDesktopHoverPath(null);
    }, []);

    const openDesktopOnHover = event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(hoverCloseTimer.current);
        setDesktopHoverPath(pathname);
    };
    const closeDesktopOnLeave = event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(hoverCloseTimer.current);
        hoverCloseTimer.current = setTimeout(() => setDesktopHoverPath(null), 220);
    };
    useEffect(() => () => clearTimeout(hoverCloseTimer.current), [pathname]);

    useEffect(() => {
        if (!drop) return;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const desktop = window.matchMedia('(min-width: 1121px)');
        const closeOnDesktop = () => { if (desktop.matches) setDropPath(null); };
        const closeOnEscape = event => { if (event.key === 'Escape') setDropPath(null); };
        desktop.addEventListener('change', closeOnDesktop);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.body.style.overflow = previousOverflow;
            desktop.removeEventListener('change', closeOnDesktop);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [drop]);

    useEffect(() => {
        if (!desktopOpen) return;
        const closeOutside = event => {
            if (!navigationRef.current?.contains(event.target)) closeDesktop();
        };
        const closeOnEscape = event => {
            if (event.key === 'Escape') {
                closeDesktop();
                toggleRef.current?.focus();
            }
        };
        const mobile = window.matchMedia('(max-width: 1120px)');
        const closeOnMobile = () => { if (mobile.matches) closeDesktop(); };
        document.addEventListener('pointerdown', closeOutside);
        document.addEventListener('focusin', closeOutside);
        document.addEventListener('keydown', closeOnEscape);
        mobile.addEventListener('change', closeOnMobile);
        return () => {
            document.removeEventListener('pointerdown', closeOutside);
            document.removeEventListener('focusin', closeOutside);
            document.removeEventListener('keydown', closeOnEscape);
            mobile.removeEventListener('change', closeOnMobile);
        };
    }, [desktopOpen, closeDesktop]);

    function renderRoom(key) {
        const room = redesignedRooms.find(item => item.key === key);
        const translation = roomList.find(item => item.key === key);
        const name = translation?.name || room.name;
        const players = translation?.players || roomText('theBarberShop.players');
        return <Link className="navMegaRoom" href={withLocale(room.href)} key={key} onClick={closeDesktop} aria-current={isActive(room.href) ? 'page' : undefined}>
            <Image src={room.image} alt="" width={60} height={60} sizes="60px" />
            <span className="navMegaRoom__copy">
                <span className="navMegaRoom__title">{name}{room.first && <small>{t('megaMenu.firstTime')}</small>}</span>
                <span className="navMegaRoom__facts">{players} {t('megaMenu.players')} &middot; 60 min</span>
            </span>
        </Link>;
    }

    return <div className="siteNavigation" ref={navigationRef}>
        <nav className="siteNavbar" aria-label={t('mobile.navigation')}>
            <Link className="siteNavbar__brand" href={withLocale('/')} onClick={closeDesktop}>
                <Image src="/logo.png" alt={t('logoAlt')} width={119} height={44} />
            </Link>
            <div className="siteNavbar__links">
                <button className="navRoomsToggle" type="button" ref={toggleRef} aria-expanded={desktopOpen} aria-controls="desktopRoomMenu"
                    onPointerEnter={openDesktopOnHover} onPointerLeave={closeDesktopOnLeave}
                    onClick={() => { if (desktopPath === pathname) closeDesktop(); else setDesktopPath(pathname); }}>
                    {t('megaMenu.label')}<PiCaretDownBold aria-hidden="true" />
                </button>
                {[['/cumpleanios', 'link3'], ['/empresas', 'link2'], ['/precios', 'prices'], ['/faq', 'link6']].map(([href, label]) =>
                    <Link className="navLink" href={withLocale(href)} key={href} aria-current={isActive(href) ? 'page' : undefined} onClick={closeDesktop}>{t(label)}</Link>)}
            </div>
            <div className="siteNavbar__actions">
                <a className="languageSwitcher" href={localizedPath} hrefLang={nextLocale}>{languageButtonLabel}</a>
                {showBookingButton && <Link className="button-g" href={bookingHref} onClick={closeDesktop}>{bookingLabel}</Link>}
            </div>
            <div id="navDivMobile">
                {showBookingButton && <Link className="button-g" href={bookingHref}>{bookingLabel}</Link>}
                <button type="button" aria-expanded={drop} aria-controls="navDrop" aria-label={t(drop ? 'mobile.close' : 'mobile.open')} onClick={() => setDrop(!drop)}>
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
        </nav>
        <div className="navMega" id="desktopRoomMenu" data-open={desktopOpen} aria-hidden={!desktopOpen} inert={!desktopOpen} role="region" aria-label={t('megaMenu.label')}
            onPointerEnter={openDesktopOnHover} onPointerLeave={closeDesktopOnLeave}>
            <section className="navMega__recoleta" aria-labelledby="nav-recoleta">
                <Link className="navMegaSite navMegaSite--recoleta" href={withLocale('/recoleta')} onClick={closeDesktop}>
                    <PiMapPinFill aria-hidden="true" /><span><strong id="nav-recoleta">{t('mobileRooms.recoleta')}</strong><span>{t('mobile.recoletaAddress')} &middot; <b>{t('megaMenu.directions')}</b> &rsaquo;</span></span>
                </Link>
                <div className="navMega__recoletaRooms">{recoletaOrder.map(renderRoom)}</div>
            </section>
            <section className="navMega__palermo" aria-labelledby="nav-palermo">
                <Link className="navMegaSite navMegaSite--palermo" href={withLocale('/palermo')} onClick={closeDesktop}>
                    <PiMapPinFill aria-hidden="true" /><span><strong id="nav-palermo">{t('mobileRooms.palermo')} <small>{t('mobile.new')}</small></strong><span>{t('mobile.palermoAddress')} &middot; <b>{t('megaMenu.directions')}</b> &rsaquo;</span></span>
                </Link>
                <div className="navMega__palermoRooms">{renderRoom('theBarberShop')}</div>
            </section>
            <aside className="navMegaHelp">
                <h2>{t('megaMenu.helpTitle')}</h2>
                <p>{t('megaMenu.helpText')} <strong>{t('megaMenu.firstTime')}</strong> {t('megaMenu.helpEnd')}</p>
                <Link href={withLocale('/salas')} onClick={closeDesktop}>{t('megaMenu.compare')}<PiArrowRightBold aria-hidden="true" /></Link>
            </aside>
        </div>
        {showWhatsapp && <a id="whatsapp" className="siteWhatsapp" href={whatsappHref} onClick={() => onWhatsapp('floating')} target="_blank" rel="noopener noreferrer" aria-label={t('mobile.whatsapp')}><FaWhatsapp aria-hidden="true" /></a>}
        <div id="navDrop" hidden={!drop} role="navigation" aria-label={t('mobile.navigation')}>
            <article>
                <div className="navDropLinks">
                    {[
                        ['/salas', 'rooms', 'roomsHint'],
                        ['/cumpleanios', 'birthdays', 'birthdaysHint'],
                        ['/empresas', 'companies', 'companiesHint'],
                        ['/precios', 'prices', 'pricesHint'],
                        ['/faq', 'questions', 'questionsHint'],
                    ].map(([href, label, hint]) => <Link key={href} href={withLocale(href)} aria-current={isActive(href) ? 'page' : undefined} onClick={() => setDrop(false)}>
                        <strong>{t('mobile.' + label)}</strong>
                        <span>{t('mobile.' + hint)} <span aria-hidden="true">&#8250;</span></span>
                    </Link>)}
                </div>
                <div className="navDropSites">
                    {['recoleta', 'palermo'].map(site => <div className="navDropSite" key={site}>
                        <Link className="navDropSiteCard" href={withLocale('/' + site)} aria-current={isActive('/' + site) ? 'page' : undefined} onClick={() => setDrop(false)}>
                        <strong>{t('desktopRooms.' + site)} {site === 'palermo' && <small className="navDropNew">{t('mobile.new')}</small>}</strong>
                        <span>{t('mobile.' + site + 'Address')}</span>
                        <span className="navDropSiteDetail">{t('mobile.' + site + 'Detail')}</span>
                        </Link>
                        <Link className="navDropMore" href={withLocale('/' + site)} onClick={() => setDrop(false)}>{t('mobile.more')}</Link>
                    </div>)}
                </div>
                <footer className="navDropFooter">
                    <a className="button-a navDropWhatsapp" href={whatsappHref} onClick={() => onWhatsapp('mobile_menu')} target="_blank" rel="noopener noreferrer">
                        <FaWhatsapp aria-hidden="true" />{t('mobile.whatsapp')}
                    </a>
                    <div className="navDropUtilities">
                        <Link href={withLocale('/gift-card')} onClick={() => setDrop(false)}>{t('link4')}</Link>
                        <a className="languageSwitcher" href={localizedPath} hrefLang={nextLocale} onClick={() => setDrop(false)}>{languageButtonLabel}</a>
                    </div>
                </footer>
            </article>
        </div>
    </div>;
};
