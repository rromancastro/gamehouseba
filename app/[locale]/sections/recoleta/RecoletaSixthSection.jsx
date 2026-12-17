"use client";

import Link from "next/link"
import { Fragment } from "react"
import { LinkComponent } from "../../components/LinkComponent"
import { useLocale, useTranslations } from "next-intl"
import { getVenueHours, venues } from "@/app/lib/venueDetails"
import {useVenueHours} from '../../components/VenueHoursProvider';

export const RecoletaSixthSection = () => {
    const common = useTranslations('common.visitPlanning')
    const t = useTranslations('recoleta.visit')
    const buttons = useTranslations('common.buttons')
    const locale = useLocale();
    const venue = venues.recoleta;
    const hours = getVenueHours('recoleta', locale, useVenueHours());

    return <section id="recoletaSixthSetion">
        <h2>{common('title').split('\n')[0]} <br /> {common('title').split('\n')[1]}</h2>
        <div id="recoletaInfo">
            <article>
                <h3>{t('siteTitle')}</h3>
                <div>
                    <p>
                        <span>{common('labels.address')}</span>
                        {t('address').split('\n')[0]} <br />
                        {t('address').split('\n')[1]} <br />
                        {t('address').split('\n')[2]}
                        <span>{common('labels.contact')}</span>
                        <a href={'tel:' + venue.tel}>{venue.telephone}</a>
                        <span>{common('labels.hours')}</span>
                        {hours.map((hour, index) => <Fragment key={hour}>
                            {hour}{index < hours.length - 1 && <br />}
                        </Fragment>)}
                        <span>{common('labels.rooms')}</span>
                        {t('rooms')}
                    </p>
                    <p>
                        <span>{common('labels.parking')}</span>
                        {t('parking').split('\n')[0]} <br />
                        {t('parking').split('\n')[1]} <br />
                        <span>{common('labels.location')}</span>
                        {t('location')}
                    </p>
                </div>
                <LinkComponent href={'/recoleta#recoletaFifthSection'}>{buttons('viewRooms')}</LinkComponent>
            </article>
            <div id="sixthSectionIframeContainer">
                <iframe title={locale === "en" ? "Map of the Recoleta venue" : "Mapa de la sede Recoleta"} src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3284.289789713763!2d-58.391077724899695!3d-34.59683295713345!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95bccab929916cf3%3A0xa9a49a892eea7257!2sGAME%20HOUSE%20-%20Escape%20Room%20en%20Buenos%20Aires!5e0!3m2!1ses-419!2sar!4v1775585091415!5m2!1ses-419!2sar" allowFullScreen="" loading="lazy" referrerPolicy="no-referrer-when-downgrade"></iframe>
                <Link href={'https://maps.app.goo.gl/8soW3H5Zx7nGiMsB6'} target="_blank">{buttons('howToGetThere')}</Link>
            </div>
        </div>
    </section>
}
