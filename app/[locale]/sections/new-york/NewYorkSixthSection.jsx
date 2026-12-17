"use client";

import Link from "next/link"
import { Fragment } from "react"
import { LinkComponent } from "../../components/LinkComponent"
import { useLocale, useTranslations } from "next-intl"
import { getVenueHours, venues } from "@/app/lib/venueDetails"
import {useVenueHours} from '../../components/VenueHoursProvider';

export const NewYorkSixthSection = () => {
    const common = useTranslations('common.visitPlanning')
    const t = useTranslations('newYork.visit')
    const buttons = useTranslations('common.buttons')
    const locale = useLocale();
    const venue = venues.palermo;
    const hours = getVenueHours('palermo', locale, useVenueHours());
    const transport = t.raw('transport')

    return <section id="newYorkSixthSetion">
        <h2>{common('title').split('\n')[0]} <br /> {common('title').split('\n')[1]}</h2>
        <div id="newYorkInfo">
            <article>
                <h3>{t('siteTitle')}</h3>
                <div>
                    <p>
                        <span>{common('labels.address')}</span>
                        {t('address').split('\n')[0]} <br />
                        {t('address').split('\n')[1]}  <br />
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
                    <div>
                        <p>
                            <span>{common('labels.parking')}</span>
                            {t('parking').split('\n')[0]} <br />
                            {t('parking').split('\n')[1]} <br />
                            <span>{common('labels.location')}</span>
                            {t('location')}
                        </p>
                        <ul>
                            {transport.map((item) => <li key={item}>{item}</li>)}
                        </ul>
                    </div>
                </div>
                <LinkComponent href={'/palermo#newYorkFifthSection'}>{buttons('viewRooms')}</LinkComponent>
            </article>
            <div id="sixthSectionIframeContainer">
                <iframe title={locale === "en" ? "Map of the Palermo venue" : "Mapa de la sede Palermo"} src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3285.0124432397333!2d-58.42475890000001!3d-34.5785517!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x95bcb59b14356a6d%3A0x9f8b2ee037b72e13!2sAv.%20Sta.%20Fe%204569%2C%20C1425BHH%20Villa%20Ballester%2C%20Cdad.%20Aut%C3%B3noma%20de%20Buenos%20Aires!5e0!3m2!1ses-419!2sar!4v1782400327973!5m2!1ses-419!2sar" width="600" height="450" allowFullScreen="" loading="lazy" referrerPolicy="strict-origin-when-cross-origin"></iframe>
                <Link target="_blank" href={'https://maps.app.goo.gl/HyEkPEbrKQLAvc6W7'}>{buttons('howToGetThere')}</Link>
            </div>
        </div>
    </section>
}
