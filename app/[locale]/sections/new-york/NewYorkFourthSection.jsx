import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { LinkComponent } from "../../components/LinkComponent";

export const NewYorkFourthSection = () => {
    const t = useTranslations('common.bookingSteps');
    const buttons = useTranslations('common.buttons');
    const steps = t.raw('items');

    return (
        <section id="newYorkFourthSection">
            <Image src="/recoleta/casa.avif" alt="Casa" width={653} height={566} />
            <div>
                <h3>{t('title')}</h3>
                {steps.map((step, index) => <p key={step}><span>{index + 1}.</span>{step}</p>)}
                <LinkComponent href={'/reservar'} className="button-a">{buttons('availableSlots')}</LinkComponent>
                <p>{t('note')}</p>
            </div>
        </section>
    );
};
