"use client"

import Image from "next/image"
import { Video } from "../../components/Video"
import { LinkComponent } from "../../components/LinkComponent"
import { useTranslations } from "next-intl"

export const HomeHeader = () => {
    const t = useTranslations('home.header')
    return <section id="homeHeader">
        <div className="homeHeader__sticky">
            <div className="homeHeader__scene">
                <Image
                    className="homeHeader__videoFallback"
                    src="/home/header.avif"
                    alt=""
                    fill
                    sizes="100vw"
                    preload
                    aria-hidden="true"
                />
                <Video src="/home/heroVideo.mp4" eager className="homeHeader__video" />

                <div className="homeHeader__content">
                    <h1>
                        {t('title').split('\n')[0]}
                        <br />
                        {t('title').split('\n')[1]}
                        <br />
                        {t('title').split('\n')[2]}
                    </h1>
                    <div className="homeHeader__copy">
                        <p>{t('subtitle')}</p>
                        <LinkComponent className="button-g" href={"/reservar"}>{t('button')}</LinkComponent>
                        <p>{t('p')}</p>
                    </div>
                </div>
            </div>


        </div>
    </section>
}
