'use client';
import Image from 'next/image';
import {useTranslations} from 'next-intl';
import {FaUsers, FaWhatsapp, FaCheck, FaMapMarkerAlt, FaRegCalendarAlt, FaPrint} from 'react-icons/fa';
import {TbClock} from 'react-icons/tb';
import {MdOutlineRemoveRedEye} from 'react-icons/md';
import {Textura} from './Textura';
import {LinkComponent} from './LinkComponent';
import {buildBookingCalendarUrl} from '@/app/lib/bookingCalendar.mjs';
import {useTranslatedSalas} from '../helpers/useTranslatedSalas';
import {formatBookingConfirmationPrice as formatPrice} from '@/app/lib/bookingConfirmationDetails.mjs';

export function ReservationHeader() {
    const header=useTranslations('booking').raw('header');
    return (<section id="turneraHeader">
                <h1>{header.title.split('\n')[0]} <br /> {header.title.split('\n')[1]}</h1>
                <p>{header.subtitle}</p>
                <Textura select={'gotas-rosas-aqua'} />
            </section>);
}

export function BookingConfirmation({roomName: selectedRoomName, siteLabel: selectedSiteLabel,
    timeLabel: selectedTimeLabel, dateLabel: selectedDateLabel, reservationNumber,
    totalAmount: totalPriceAmount, email='', onPrint: printReservation, recommendedRooms,
    depositAmount=null, balanceAmount=null, testMode=false, roomKey, players=0, siteAddress='',
    startTime, endTime, cashDiscountAvailable=false, cashCodeApplied=false}) {
    const confirmation = useTranslations('booking').raw('confirmation');
    const t = useTranslations('booking.confirmation.card');
    const commonCards = useTranslations('common.cards');
    const commonButtons = useTranslations('common.buttons');
    const catalog = useTranslatedSalas();
    const salasRandom = recommendedRooms || catalog.filter(room => room.key !== roomKey)
        .sort((a,b) => a.key.localeCompare(b.key)).slice(0,3);
    const room = catalog.find(item => item.key === roomKey);
    const address = siteAddress || (roomKey === 'theBarberShop' ? 'Av. Santa Fe 4569, CABA' : roomKey ? 'Paran\u00e1 1022, CABA' : selectedSiteLabel || '');
    const mapUrl = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
    const durationMinutes = Number.parseInt(room?.tiempo, 10) || 60;
    const outstanding = Number.isFinite(balanceAmount) ? balanceAmount : totalPriceAmount;
    const paymentNote = Number.isFinite(outstanding) && outstanding === 0 ? t('paid') : t('payOnSite');
    const playerText = players > 0 ? t('players', {count: players}) : '';
    const shareMessage = [t('shareIntro', {room: selectedRoomName}),
        [selectedDateLabel, selectedTimeLabel].filter(Boolean).join(' · '),
        [address, selectedSiteLabel].filter(Boolean).join(' · '), playerText,
        t('arrival'), mapUrl].filter(Boolean).join('\n');
    const whatsappUrl = 'https://wa.me/?text=' + encodeURIComponent(shareMessage);
    const contactUrl = 'https://wa.me/5491164990581?text=' + encodeURIComponent(t('contactMessage', {number: reservationNumber || '', room: selectedRoomName}));
    const calendarUrl = buildBookingCalendarUrl({roomName: selectedRoomName, siteAddress: address, startTime, endTime,
        durationMinutes, details: [t('arrival'), playerText, mapUrl].filter(Boolean).join('\n')});
    return (<div id="turneraStep3">
        <article className="bookingConfirmationCard" aria-live="polite">
            <header className="bookingConfirmationCard__header">
                <span className="bookingConfirmationCard__check" aria-hidden="true"><FaCheck /></span>
                <h2>{testMode ? t('testTitle') : t('title')}</h2>
                {testMode ? <p>{t('testNotice')}</p> : <p>{email ? t('emailSentTo', {email}) : t('emailSent')}</p>}
            </header>
            <div className="bookingConfirmationCard__content">
                <section className="bookingConfirmationCard__summary" aria-label={t('summary')}>
                    <h3>{selectedRoomName}</h3>
                    <p><FaRegCalendarAlt aria-hidden="true" /><span><strong>{selectedDateLabel} · {selectedTimeLabel}</strong></span></p>
                    <p><FaMapMarkerAlt aria-hidden="true" /><span>{address}{selectedSiteLabel && <> · {selectedSiteLabel}</>} · <a href={mapUrl} target="_blank" rel="noopener noreferrer">{t('map')}</a></span></p>
                    <p><FaUsers aria-hidden="true" /><span>{playerText}{playerText && Number.isFinite(totalPriceAmount) && ' · '}{Number.isFinite(totalPriceAmount) && <strong>{formatPrice(totalPriceAmount)}</strong>} {paymentNote}</span></p>
                    {Number.isFinite(depositAmount) && <p className="bookingConfirmationCard__payment"><span>{t('deposit')} <strong>{formatPrice(depositAmount)}</strong></span></p>}
                    {Number.isFinite(balanceAmount) && <p className="bookingConfirmationCard__payment"><span>{t('balance')} <strong>{formatPrice(balanceAmount)}</strong></span></p>}
                </section>
                <div className="bookingConfirmationCard__actions">
                    <a className="bookingConfirmationCard__share" href={whatsappUrl} target="_blank" rel="noopener noreferrer"><FaWhatsapp aria-hidden="true" />{t('share')}</a>
                    {calendarUrl && <a className="bookingConfirmationCard__calendar" href={calendarUrl} target="_blank" rel="noopener noreferrer"><FaRegCalendarAlt aria-hidden="true" />{t('calendar')}</a>}
                    <button className="bookingConfirmationCard__print" type="button" onClick={printReservation}><FaPrint aria-hidden="true" />{confirmation.print}</button>
                </div>
                <section className="bookingConfirmationCard__instructions">
                    <h3>{t('gameDay')}</h3>
                    <ul>
                        <li>{t('arrival')}</li>
                        <li>{Number.isFinite(outstanding) && outstanding === 0 ? t('fullyPaid') : t('paymentOnSite')}</li>
                        {cashCodeApplied ? <li>{t('cashApplied')}</li> : cashDiscountAvailable && <li>{t('cashOffer')}</li>}
                    </ul>
                </section>
            </div>
            <footer className="bookingConfirmationCard__footer">
                <a href={contactUrl} target="_blank" rel="noopener noreferrer">{t('contact')}</a>
                <p>{t('code')} {reservationNumber}</p>
            </footer>
        </article>
        <p id="bookeo">Powered by <b>Bookeo</b></p>

                    <section id="homeFourthSection">
                        <h2>OTRAS SALAS <br /> RECOMENDADAS</h2>

                        <div>
                            {
                                salasRandom.map(sala => (
                                    <article key={sala.nombre}>
                                        <Textura select={sala.textura} rotate="0deg" />
                                        <Image src={sala.imagen} alt="fourthSection card" width={372} height={328} />
                                        <div>
                                            <h3>{sala.nombre}</h3>
                                            <p>
                                                <span>{sala.cantidad} <FaUsers /></span>
                                                <span>{sala.tiempo} <TbClock /></span>
                                                <span>{commonCards('difficultyLabel')} <b>{sala.dificultad}</b></span>
                                            </p>
                                            <LinkComponent href={sala.link}>Info sala</LinkComponent>
                                        </div>
                                    </article>
                                ))
                            }
                        </div>

                        <LinkComponent className="button-g" href={'/recoleta'}>{commonButtons('viewAll')}<MdOutlineRemoveRedEye size={24} /></LinkComponent>
                    </section>
                </div>);
}
