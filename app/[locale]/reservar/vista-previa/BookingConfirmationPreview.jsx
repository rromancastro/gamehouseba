'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { BookingConfirmation } from '../../components/BookingConfirmation';
import { downloadReservationPdf } from '@/app/lib/reservationPdf.mjs';

export function BookingConfirmationPreview() {
    const locale = useLocale();
    const english = locale === 'en';
    const rooms = useTranslations('rooms');
    const [payment, setPayment] = useState('local');
    const roomName = rooms('guardian.title').replace(/\n/g, ' ');
    const siteLabel = english ? 'Recoleta venue' : 'Sede Recoleta';
    const siteAddress = 'Paraná 1022, CABA';
    const depositAmount = payment === 'deposit' ? 30000 : payment === 'paid' ? 105000 : null;
    const balanceAmount = depositAmount == null ? null : 105000 - depositAmount;
    const dateLabel = new Intl.DateTimeFormat(english ? 'en-US' : 'es-AR', {
        timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }).format(new Date('2026-12-11T20:15:00-03:00'));
    const print = () => downloadReservationPdf({
        locale, roomName, siteLabel, siteAddress, reservationNumber: 'DEMO-123456',
        slotDate: dateLabel, slotTime: '20:15', basePrice: '105.000 ARS', finalPrice: '105.000 ARS',
        logoUrl: window.location.origin + '/logo-email.png',
        ...(depositAmount == null ? {} : { depositPaid: `${depositAmount.toLocaleString('es-AR')} ARS`,
            remainingBalance: `${balanceAmount.toLocaleString('es-AR')} ARS` }),
    });

    return <main id="turneraComponent">
        <span className="skipTarget" id="main-content" tabIndex={-1} />
        <aside className="bookingConfirmationPreview">
            <p>{english ? 'Preview with sample data. No booking is created.' : 'Vista previa con datos de ejemplo. No se crea ninguna reserva.'}</p>
            <div role="group" aria-label={english ? 'Payment example' : 'Ejemplo de pago'}>
                {[
                    ['local', english ? 'Pay at venue' : 'Pago en el local'],
                    ['deposit', english ? 'Deposit paid' : 'Con seña'],
                    ['paid', english ? 'Fully paid' : 'Pago completo'],
                ].map(([value, label]) => <button key={value} type="button" aria-pressed={payment === value} onClick={() => setPayment(value)}>{label}</button>)}
            </div>
        </aside>
        <BookingConfirmation roomKey="guardian" roomName={roomName} siteLabel={siteLabel} siteAddress={siteAddress}
            dateLabel={dateLabel} timeLabel="20:15" startTime="2026-12-11T20:15:00-03:00" endTime="2026-12-11T21:15:00-03:00"
            reservationNumber="DEMO-123456" players={3} totalAmount={105000} email="ejemplo@example.com"
            depositAmount={depositAmount} balanceAmount={balanceAmount} cashDiscountAvailable={payment === 'local'} onPrint={print} />
    </main>;
}
