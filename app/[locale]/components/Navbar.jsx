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
            <Link style={{ color: pathname.includes('salas') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('salas') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('salas') ? '4px' : '0px', transform: pathname.includes('salas') ? 'translateY(-2px)' : '0' }} href={withLocale('/salas')}>{t('link1')}</Link>
            <Link style={{ color: pathname.includes('empresas') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('empresas') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('empresas') ? '4px' : '0px', transform: pathname.includes('empresas') ? 'translateY(-2px)' : '0' }} href={withLocale('/empresas')}>{t('link2')}</Link>
            <Link style={{ color: pathname.includes('cumpleanios') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('cumpleanios') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('cumpleanios') ? '4px' : '0px', transform: pathname.includes('cumpleanios') ? 'translateY(-2px)' : '0' }} href={withLocale('/cumpleanios')}>{t('link3')}</Link>
            <Link style={{ color: pathname.includes('gift-card') ? '#C6EF4C' : '#fff', textDecoration: pathname.includes('gift-card') ? 'underline 2px' : 'none', textUnderlineOffset: pathname.includes('gift-card') ? '4px' : '0px', transform: pathname.includes('gift-card') ? 'translateY(-2px)' : '0' }} href={withLocale('/gift-card')}>{t('link4')}</Link>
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
        <Link href={'/'} id="whatsapp">
            <svg width="40" height="41" viewBox="0 0 40 41" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M34.1709 5.96559C32.3278 4.06752 30.1327 2.56253 27.7136 1.53835C25.2945 0.514164 22.6997 -0.00873947 20.0804 0.000110485C9.10553 0.000110485 0.160804 9.12259 0.160804 20.3156C0.160804 23.903 1.08543 27.388 2.81407 30.463L0 41L10.5528 38.171C13.4673 39.7905 16.7437 40.6515 20.0804 40.6515C31.0553 40.6515 40 31.529 40 20.3361C40 14.9036 37.9296 9.79908 34.1709 5.96559ZM20.0804 37.2075C17.1055 37.2075 14.191 36.3875 11.6382 34.85L11.0352 34.481L4.76382 36.162L6.43216 29.93L6.03015 29.2945C4.37698 26.603 3.49935 23.4916 3.49749 20.3156C3.49749 11.0086 10.9347 3.4236 20.0603 3.4236C24.4824 3.4236 28.6432 5.1866 31.7588 8.38459C33.3017 9.9505 34.5245 11.8133 35.356 13.8649C36.1876 15.9165 36.6115 18.1161 36.603 20.3361C36.6432 29.643 29.206 37.2075 20.0804 37.2075ZM29.1658 24.5795C28.6633 24.3335 26.2111 23.1035 25.7688 22.9191C25.3065 22.7551 24.9849 22.673 24.6432 23.165C24.3015 23.6775 23.3568 24.8255 23.0754 25.1535C22.794 25.502 22.4925 25.543 21.9899 25.2765C21.4874 25.0305 19.8794 24.477 17.9899 22.7551C16.5025 21.4021 15.5176 19.7416 15.2161 19.2291C14.9347 18.7166 15.1759 18.4501 15.4372 18.1836C15.6583 17.9581 15.9397 17.5891 16.1809 17.3021C16.4221 17.0151 16.5226 16.7896 16.6834 16.4616C16.8442 16.1131 16.7638 15.8261 16.6432 15.5801C16.5226 15.3341 15.5176 12.8331 15.1156 11.8081C14.7136 10.8241 14.2915 10.9471 13.9899 10.9266H13.0251C12.6834 10.9266 12.1608 11.0496 11.6985 11.5621C11.2563 12.0746 9.96985 13.3046 9.96985 15.8056C9.96985 18.3066 11.7588 20.7256 12 21.0536C12.2412 21.4021 15.5176 26.527 20.5025 28.7205C21.6884 29.2535 22.6131 29.561 23.3367 29.7865C24.5226 30.176 25.608 30.1145 26.4724 29.9915C27.4372 29.848 29.4271 28.7615 29.8291 27.5725C30.2513 26.3835 30.2513 25.379 30.1105 25.1535C29.9698 24.928 29.6683 24.8255 29.1658 24.5795Z" fill="black" />
            </svg>
        </Link>
    </nav>
}
