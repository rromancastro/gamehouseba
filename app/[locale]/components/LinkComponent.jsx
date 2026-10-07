import { useLocale } from "next-intl";
import Link from "next/link"
import { localizeHref } from "@/app/lib/routes";

export const LinkComponent = ({ href, children, className, target = '', onClick }) => {
    const locale = useLocale();

    return <Link href={localizeHref(`${href}`, locale)} target={target} className={className} onClick={onClick}>{children}</Link>
}
