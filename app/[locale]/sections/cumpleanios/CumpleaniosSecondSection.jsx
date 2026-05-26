import { useTranslations } from "next-intl";

export const CumpleaniosSecondSection = () => {
    const t = useTranslations('cumpleanios.eventDynamics');
    const steps = t.raw('steps');

    return (
        <section id="cumpleaniosSecondSection">
            <h2>{t('title').split('\n')[0]} <br /> {t('title').split('\n')[1]}</h2>
            <div>
                <article>
                    <h3>{steps[0].number} <span>{steps[0].title}</span></h3>
                    <p>{steps[0].textStart} <br /> <b>{steps[0].bold}</b></p>
                </article>
                <article>
                    <h3>{steps[1].number} <span>{steps[1].title}</span></h3>
                    <p><b>{steps[1].bold}</b> {steps[1].text} <br /> {steps[1].textLine2}</p>
                </article>
                <article>
                    <h3>{steps[2].number} <span>{steps[2].title}</span></h3>
                    <p><b>{steps[2].bold}</b> {steps[2].text}</p>
                </article>
                <article>
                    <h3>{steps[3].number} <span>{steps[3].title}</span></h3>
                    <p>{steps[3].text}</p>
                </article>
            </div>
        </section>
    );
};
