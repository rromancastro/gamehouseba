import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";

export const RecoletaFourthSection = () => {
    const t = useTranslations('common.bookingSteps');
    const buttons = useTranslations('common.buttons');
    const steps = t.raw('items');

    return (
        <section id="recoletaFourthSection">
            <Image src="/recoleta/casa.png" alt="Casa" width={653} height={566} />
            <div>
                <h3>{t('title')}</h3>
                {steps.map((step, index) => <p key={step}><span>{index + 1}.</span>{step}</p>)}
                <Link href={'/'} className="button-a">{buttons('availableSlots')}</Link>
                <p>{t('note')}</p>
            </div>
        </section>
    );
};
