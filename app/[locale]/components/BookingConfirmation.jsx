'use client';
import Image from 'next/image';
import {useLocale, useTranslations} from 'next-intl';
import {FaUsers} from 'react-icons/fa';
import {TbClock} from 'react-icons/tb';
import {MdOutlineRemoveRedEye} from 'react-icons/md';
import {Textura} from './Textura';
import {LinkComponent} from './LinkComponent';
import {useIsMobile} from '../helpers/useIsMobile';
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
    depositAmount=null, balanceAmount=null, testMode=false}) {
    const english=useLocale()==='en';
    const confirmation=useTranslations('booking').raw('confirmation');
    const commonCards=useTranslations('common.cards');
    const commonButtons=useTranslations('common.buttons');
    const catalog=useTranslatedSalas();
    const salasRandom=recommendedRooms || catalog.filter(room=>room.key!=='operacionMedellin')
        .sort((a,b)=>a.key.localeCompare(b.key)).slice(0,3);
    const isMobileStep3=useIsMobile(961);
    const confirmationEmailMessage=email ? confirmation.emailSent.replace(/x+@gmail\.com/i,email)
        : (english ? 'Bookeo will email your booking confirmation.' : 'Bookeo te enviará la confirmación de la reserva por email.');
    return (<div id="turneraStep3">
                    <article id="turneraStep3Card" aria-live="polite">
                        <h3>{testMode ? (english ? 'Test completed' : 'Prueba completada') : confirmation.title}</h3>
                        {testMode && <p className="reservationConfirmationEmail">{english ? 'Test environment: no real booking was created.' : 'Entorno de prueba: no se creó una reserva real.'}</p>}
                        <div>
                            <h3>{selectedRoomName}</h3>
                            <p>{selectedSiteLabel} <svg width="22" height="26" viewBox="0 0 22 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M18.2082 3.073C14.0429 -1.02433 7.28955 -1.02433 3.12422 3.073C2.13526 4.03918 1.34943 5.19331 0.812907 6.46755C0.276384 7.74178 0 9.11042 0 10.493C0 11.8756 0.276384 13.2442 0.812907 14.5185C1.34943 15.7927 2.13526 16.9468 3.12422 17.913L10.6656 25.333L18.2082 17.913C19.1972 16.9468 19.983 15.7927 20.5195 14.5185C21.0561 13.2442 21.3324 11.8756 21.3324 10.493C21.3324 9.11042 21.0561 7.74178 20.5195 6.46755C19.983 5.19331 19.1972 4.03918 18.2082 3.073ZM10.6656 13.9997C9.77489 13.9997 8.93889 13.653 8.30822 13.0237C7.68389 12.398 7.33325 11.5502 7.33325 10.6663C7.33325 9.78245 7.68389 8.93467 8.30822 8.309C8.93755 7.67967 9.77489 7.333 10.6656 7.333C11.5562 7.333 12.3936 7.67967 13.0229 8.309C13.6472 8.93467 13.9979 9.78245 13.9979 10.6663C13.9979 11.5502 13.6472 12.398 13.0229 13.0237C12.3936 13.653 11.5562 13.9997 10.6656 13.9997Z" fill="#0A001A" />
                            </svg>
                            </p>
                            {!isMobileStep3 && <p>
                                <svg width="22" height="24" viewBox="0 0 22 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="black" />
                                </svg>
                                {selectedTimeLabel} <span>{selectedDateLabel}</span>
                            </p>}
                        </div>
                        {isMobileStep3 && <div>
                            <p>
                                <svg width="22" height="24" viewBox="0 0 22 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M11.0015 0C17.0776 0 22.003 4.92537 22.003 11.0015C22.003 17.0776 17.0776 22.003 11.0015 22.003C4.92537 22.003 0 17.0776 0 11.0015C0 4.92537 4.92537 0 11.0015 0ZM11.0015 2.2003C8.66728 2.2003 6.42866 3.12757 4.77811 4.77811C3.12757 6.42866 2.2003 8.66728 2.2003 11.0015C2.2003 13.3357 3.12757 15.5743 4.77811 17.2249C6.42866 18.8754 8.66728 19.8027 11.0015 19.8027C13.3357 19.8027 15.5743 18.8754 17.2249 17.2249C18.8754 15.5743 19.8027 13.3357 19.8027 11.0015C19.8027 8.66728 18.8754 6.42866 17.2249 4.77811C15.5743 3.12757 13.3357 2.2003 11.0015 2.2003ZM11.0015 4.4006C11.271 4.40064 11.531 4.49956 11.7324 4.67862C11.9338 4.85768 12.0624 5.10442 12.0939 5.37203L12.1016 5.50075V10.546L15.0798 13.5241C15.2771 13.7221 15.3916 13.9878 15.4001 14.2672C15.4087 14.5465 15.3105 14.8187 15.1257 15.0284C14.9408 15.238 14.6831 15.3694 14.4048 15.3959C14.1266 15.4224 13.8487 15.342 13.6276 15.1711L13.5241 15.0798L10.2237 11.7793C10.0527 11.6082 9.94289 11.3855 9.91125 11.1456L9.90135 11.0015V5.50075C9.90135 5.20897 10.0173 4.92914 10.2236 4.72283C10.4299 4.51651 10.7097 4.4006 11.0015 4.4006Z" fill="black" />
                                </svg>
                                {selectedTimeLabel}
                            </p>
                            <p>
                                {selectedDateLabel}
                            </p>
                        </div>}
                        <p className="reservationConfirmationNumber">{confirmation.reservationNumber.before} <b>{reservationNumber}</b></p>
                        {Number.isFinite(totalPriceAmount) && <p className="reservationConfirmationPrice">{confirmation.price.before} <b>{formatPrice(totalPriceAmount)}</b></p>}
                        {Number.isFinite(depositAmount) && <p className="reservationConfirmationPayment">{english ? 'Deposit paid:' : 'Seña pagada:'} <b>{formatPrice(depositAmount)}</b></p>}
                        {Number.isFinite(balanceAmount) && <p className="reservationConfirmationPayment">{english ? 'Remaining balance:' : 'Saldo pendiente:'} <b>{formatPrice(balanceAmount)}</b></p>}
                        {!testMode && <p className="reservationConfirmationEmail">{confirmationEmailMessage}</p>}
                        {!testMode && <p className="reservationConfirmationSpam">{confirmation.spamNotice}</p>}
                        <button type="button" onClick={printReservation}>{confirmation.print}</button>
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
