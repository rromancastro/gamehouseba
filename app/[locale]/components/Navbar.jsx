"use client"
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation";

export const Navbar = () => {
    const t = useTranslations('navbar');
    const locale = useLocale();
    const pathname = usePathname();
    const router = useRouter();

    const withLocale = (path) => {
        if (path === '/') return `/${locale}`;
        return `/${locale}${path}`;
    };

    const nextLocale = locale === 'es' ? 'en' : 'es';
    const languageButtonLabel = locale;
    const basePath = pathname.replace(/^\/(es|en)(?=\/|$)/, '') || '/';
    const localizedPath = `/${nextLocale}${basePath === '/' ? '' : basePath}`;

    const handleLanguageChange = () => {
        router.push(localizedPath);
    };
    console.log(pathname);
    

    return <nav>
        <Link href={withLocale('/')}>
            <Image src="/logo.png" alt="Logo" width={119} height={44} />
        </Link>

        <div>
            <Link style={{color: pathname.includes('salas') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('salas') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('salas') ? '4px' : '0px', transform: pathname.includes('salas') ? 'translateY(-2px)' : '0'}} href={withLocale('/salas')}>{t('link1')}</Link>
            <Link style={{color: pathname.includes('empresas') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('empresas') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('empresas') ? '4px' : '0px', transform: pathname.includes('empresas') ? 'translateY(-2px)' : '0'}} href={withLocale('/empresas')}>{t('link2')}</Link>
            <Link style={{color: pathname.includes('cumpleanios') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('cumpleanios') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('cumpleanios') ? '4px' : '0px', transform: pathname.includes('cumpleanios') ? 'translateY(-2px)' : '0'}} href={withLocale('/cumpleanios')}>{t('link3')}</Link>
            <Link style={{color: pathname.includes('gift-card') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('gift-card') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('gift-card') ? '4px' : '0px', transform: pathname.includes('gift-card') ? 'translateY(-2px)' : '0'}} href={withLocale('/gift-card')}>{t('link4')}</Link>
        </div>

        <div>
            <Link className="button-g" href={withLocale('/')}>{t('button')}</Link>
            <p
                onClick={handleLanguageChange}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleLanguageChange();
                    }
                }}
                role="button"
                tabIndex={0}
            >
                {languageButtonLabel}
            </p>
        </div>
    </nav>
}
