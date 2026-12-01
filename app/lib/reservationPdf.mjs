export const escapeHtml = (value = "") => {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
};

export const getPdfCopy = (locale) => {
    if (locale === "en") {
        return {
            title: "RESERVATION\nCONFIRMED",
            bookingNumber: "Booking number:",
            finalPrice: "Final price:",
            price: "Price:",
            depositPaid: "Deposit paid:",
            remainingBalance: "Remaining balance:",
        };
    }

    return {
        title: "RESERVA\nCONFIRMADA",
        bookingNumber: "Numero de reserva:",
        finalPrice: "Precio final:",
        price: "Precio:",
        depositPaid: "Se\u00f1a pagada:",
        remainingBalance: "Saldo pendiente:",
    };
};

const hasPaymentValue = value => value !== undefined && value !== null && value !== "";
const getPdfHeight = ({ depositPaid, remainingBalance }) => 625 + [depositPaid, remainingBalance].filter(hasPaymentValue).length * 40;

export const createReservationPdfElement = ({
    siteAddress,
    basePrice,
    discountCode,
    finalPrice,
    depositPaid,
    remainingBalance,
    locale,
    logoUrl,
    reservationNumber,
    roomName,
    siteLabel,
    slotDate,
    slotTime,
}) => {
    const copy = getPdfCopy(locale);
    const hasDiscountCode = Boolean(discountCode);
    const pdfHeight = getPdfHeight({ depositPaid, remainingBalance });
    const paymentRows = [[copy.depositPaid, depositPaid], [copy.remainingBalance, remainingBalance]]
        .filter(([, value]) => hasPaymentValue(value))
        .map(([label, value]) => '<p class="booking-download-pdf__payment">' + escapeHtml(label) + ' <strong>' + escapeHtml(value) + '</strong></p>')
        .join("");
    const wrapper = document.createElement("div");

    wrapper.style.position = "fixed";
    wrapper.style.left = "-10000px";
    wrapper.style.top = "0";
    wrapper.style.width = "493px";
    wrapper.style.height = `${pdfHeight}px`;
    wrapper.style.background = "#9D9D9D";
    wrapper.style.pointerEvents = "none";

    wrapper.innerHTML = `
        <style>
            @font-face {
                font-family: "VastagoPdf";
                src: url("/fonts/VastagoGrotesk-Bold.otf") format("opentype");
                font-weight: 800;
            }

            @font-face {
                font-family: "VastagoPdf";
                src: url("/fonts/VastagoGrotesk-Heavy.otf") format("opentype");
                font-weight: 900;
            }

            .booking-download-pdf,
            .booking-download-pdf * {
                box-sizing: border-box;
                color: #080018 !important;
            }

            .booking-download-pdf {
                width: 485px;
                height: ${pdfHeight - 8}px;
                margin: 4px;
                padding: 32px 52px 24px;
                border-radius: 21px;
                background: #FF9669;
                color: #080018;
                display: flex;
                flex-direction: column;
                align-items: center;
                font-family: Arial, Helvetica, sans-serif;
            }

            .booking-download-pdf > * {
                flex-shrink: 0;
            }

            .booking-download-pdf p {
                margin-bottom: 0;
            }

            .booking-download-pdf__title {
                margin: 0;
                color: #080018;
                text-align: center;
                white-space: pre-line;
                font-family: "VastagoPdf", "Arial Black", Impact, Arial, sans-serif;
                font-size: ${locale === "en" ? "34px" : "36px"};
                line-height: 0.95;
                font-weight: 900;
                letter-spacing: 0;
            }

            .booking-download-pdf__room-row {
                width: 100%;
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 18px;
                margin-top: 24px;
                font-size: 15px;
                line-height: 1;
                font-weight: 800;
            }

            .booking-download-pdf__room {
                max-width: 210px;
                font-family: "VastagoPdf", Arial, sans-serif;
                font-weight: 800;
                text-transform: uppercase;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .booking-download-pdf__site {
                display: flex;
                align-items: center;
                gap: 8px;
                white-space: nowrap;
                font-size: 13px;
                font-weight: 800;
            }

            .booking-download-pdf__pin {
                position: relative;
                width: 17px;
                height: 17px;
                border-radius: 50% 50% 50% 0;
                background: #080018;
                transform: rotate(-45deg);
                flex: 0 0 auto;
            }

            .booking-download-pdf__pin::after {
                content: "";
                position: absolute;
                width: 5px;
                height: 5px;
                left: 6px;
                top: 6px;
                border-radius: 50%;
                background: #FF9669;
            }

            .booking-download-pdf__address {
                width: 100%;
                height: 16px;
                flex-shrink: 0;
                margin: 8px 0 0;
                font-size: 13px;
                line-height: 16px;
                white-space: nowrap;
            }

            .booking-download-pdf__slot {
                width: 381px;
                min-height: 58px;
                margin-top: 7px;
                padding: 8px 18px;
                border-radius: 24px;
                background: #FFFFFF;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                font-size: 14px;
                font-weight: 800;
            }

            .booking-download-pdf__slot-time {
                display: flex;
                align-items: center;
                gap: 10px;
                flex: 0 0 auto;
                white-space: nowrap;
            }

            .booking-download-pdf__clock {
                position: relative;
                width: 18px;
                height: 18px;
                border: 2px solid #080018;
                border-radius: 50%;
                flex: 0 0 auto;
            }

            .booking-download-pdf__clock::before {
                content: "";
                position: absolute;
                width: 2px;
                height: 6px;
                left: 7px;
                top: 3px;
                background: #080018;
            }

            .booking-download-pdf__clock::after {
                content: "";
                position: absolute;
                width: 6px;
                height: 2px;
                left: 8px;
                top: 8px;
                background: #080018;
                transform: rotate(35deg);
                transform-origin: left center;
            }

            .booking-download-pdf__date {
                max-width: 136px;
                line-height: 1.15;
                text-align: right;
                white-space: normal;
            }

            .booking-download-pdf__number-label {
                margin: 18px 0 0;
                font-size: 16px;
                line-height: 1;
                font-weight: 500;
            }

            .booking-download-pdf__number {
                min-width: 226px;
                min-height: 43px;
                margin: 13px 0 0;
                padding: 7px 24px 5px;
                border-radius: 24px;
                background: #C6F23F;
                color: #080018;
                text-align: center;
                font-family: "VastagoPdf", "Arial Black", Impact, Arial, sans-serif;
                font-size: 24px;
                line-height: 1.1;
                font-weight: 900;
            }

            .booking-download-pdf__price,
            .booking-download-pdf__final {
                margin: 18px 0 0;
                font-size: 16px;
                line-height: 1;
                font-weight: 500;
            }

            .booking-download-pdf__price strong,
            .booking-download-pdf__final strong {
                font-weight: 900;
            }

            .booking-download-pdf__discount {
                margin-top: 12px;
                padding: 8px 13px;
                border: 2px solid #080018;
                border-radius: 20px;
                display: ${hasDiscountCode ? "flex" : "none"};
                align-items: center;
                gap: 10px;
                font-size: 10px;
                line-height: 1;
                font-weight: 600;
            }

            .booking-download-pdf__ticket {
                width: 18px;
                height: 11px;
                border: 1px solid #080018;
                border-radius: 3px;
                transform: rotate(-40deg);
                flex: 0 0 auto;
            }

            .booking-download-pdf__final {
                margin-top: 14px;
            }

${paymentRows ? `            .booking-download-pdf__payment { margin: 14px 0 0; font-size: 16px; line-height: 1.2; }
            .booking-download-pdf__payment strong { font-weight: 900; }
` : ""}            .booking-download-pdf__logo {
                width: 164px;
                max-height: 64px;
                height: 64px;
                margin-top: 14px;
                display: block;
                object-fit: contain;
            }
        </style>
        <main class="booking-download-pdf">
            <h1 class="booking-download-pdf__title">${escapeHtml(copy.title)}</h1>
            <section class="booking-download-pdf__room-row">
                <span class="booking-download-pdf__room">${escapeHtml(roomName)}</span>
                <span class="booking-download-pdf__site">${escapeHtml(siteLabel)}<span class="booking-download-pdf__pin"></span></span>
            </section>
            <p class="booking-download-pdf__address">${escapeHtml(siteAddress)}</p>
            <section class="booking-download-pdf__slot">
                <span class="booking-download-pdf__slot-time"><span class="booking-download-pdf__clock"></span>${escapeHtml(slotTime)}</span>
                <span class="booking-download-pdf__date">${escapeHtml(slotDate)}</span>
            </section>
            <p class="booking-download-pdf__number-label">${escapeHtml(copy.bookingNumber)}</p>
            <p class="booking-download-pdf__number">${escapeHtml(reservationNumber)}</p>
            <p class="booking-download-pdf__price">${escapeHtml(copy.price)} <strong>${escapeHtml(basePrice)}</strong></p>
            <p class="booking-download-pdf__discount">${escapeHtml(String(discountCode).toUpperCase())}<span class="booking-download-pdf__ticket"></span></p>
            <p class="booking-download-pdf__final">${escapeHtml(copy.finalPrice)} <strong>${escapeHtml(finalPrice)}</strong></p>
            ${paymentRows}<img class="booking-download-pdf__logo" src="${escapeHtml(logoUrl)}" alt="Game House" />
        </main>
    `;

    return wrapper;
};

export const downloadReservationPdf = async ({
    siteAddress,
    basePrice,
    discountCode,
    finalPrice,
    depositPaid,
    remainingBalance,
    locale,
    logoUrl,
    reservationNumber,
    roomName,
    siteLabel,
    slotDate,
    slotTime,
}) => {
    const [{ jsPDF }, html2canvasModule] = await Promise.all([
        import("jspdf"),
        import("html2canvas"),
    ]);
    const html2canvas = html2canvasModule.default;
    const pdfHeight = getPdfHeight({ depositPaid, remainingBalance });
    const doc = new jsPDF({
        orientation: "portrait",
        unit: "px",
        format: [493, pdfHeight],
        compress: true,
    });

    const pdfElement = createReservationPdfElement({
        siteAddress,
        basePrice,
        discountCode,
        finalPrice,
        depositPaid,
        remainingBalance,
        locale,
        logoUrl,
        reservationNumber,
        roomName,
        siteLabel,
        slotDate,
        slotTime,
    });

    document.body.appendChild(pdfElement);

    try {
        await document.fonts?.ready;

        const logoImage = pdfElement.querySelector("img");
        if (logoImage && !logoImage.complete) {
            await new Promise((resolve) => {
                logoImage.onload = resolve;
                logoImage.onerror = resolve;
            });
        }

        const canvas = await html2canvas(pdfElement, {
            backgroundColor: "#9D9D9D",
            scale: 2,
            useCORS: true,
            width: 493,
            height: pdfHeight,
            windowWidth: 493,
            windowHeight: pdfHeight,
        });

        doc.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 493, pdfHeight);
    } finally {
        pdfElement.remove();
    }

    const safeReservationNumber = String(reservationNumber).replace(/[^a-z0-9-]/gi, "");
    doc.save(`reserva-game-house-${safeReservationNumber || "confirmada"}.pdf`);
};
