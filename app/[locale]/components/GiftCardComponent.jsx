"use client";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { FaUsers } from "react-icons/fa";
import { IoIosArrowDown } from "react-icons/io";
import { CalendarComponent } from "./CalendarComponent";
import { RxCross1 } from "react-icons/rx";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { fetchPublicPrices } from "@/app/lib/publicPricesClient";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_REGEX = /^[a-zA-Z\u00C0-\u00FF\s]{3,}$/;
const PHONE_REGEX = /^[0-9]{8,}$/;
const GIFT_CARD_PLAYER_OPTIONS = [
    { players: 2, fallbackAmount: 0 },
    { players: 3, fallbackAmount: 0 },
    { players: 4, fallbackAmount: 0 },
    { players: 5, fallbackAmount: 0 },
    { players: 6, fallbackAmount: 0 },
];

const getPriceAmount = (value = "") => {
    const digits = value.toString().replace(/[^\d]/g, "");
    return Number(digits) || 0;
};

const formatPrice = (amount) => `$${amount.toLocaleString("es-AR")}`;

export const GiftCardComponent = () => {
    const t = useTranslations('giftCard.form');
    const errors = t.raw('errors');
    const redirectNotice = t.raw('step2.redirectNotice');

    const [showCalendar, setShowCalendar] = useState(false);
    const [step, setStep] = useState(1);

    const [showError, setShowError] = useState(false);
    const [dataError, setDataError] = useState(
        {
            nombreDestinatario: false,
            emailDestinatario: false,
            fechaDeEntrega: false,
            nombreCliente: false,
            apellidoCliente: false,
            emailCliente: false,
            telefonoCliente: false,
            direccionCliente: false,
        }
    );

    const [nombreDestinatario, setNombreDestinatario] = useState("");
    const [emailDestinatario, setEmailDestinatario] = useState("");
    const [selectedPlayers, setSelectedPlayers] = useState(3);
    const [precios, setPrecios] = useState([]);
    const [fechaDeEntrega, setFechaDeEntrega] = useState(null);

    const [nombreCliente, setNombreCliente] = useState("");
    const [apellidoCliente, setApellidoCliente] = useState("");
    const [emailCliente, setEmailCliente] = useState("");
    const [telefonoCliente, setTelefonoCliente] = useState("");
    const [direccionCliente, setDireccionCliente] = useState("");

    useEffect(() => {
        let isMounted = true;

        const getPrecios = async () => {
            try {
                const docs = await fetchPublicPrices();

                if (isMounted) {
                    setPrecios(docs);
                }
            } catch {
                if (isMounted) {
                    setPrecios([]);
                }
            }
        };

        getPrecios();

        return () => {
            isMounted = false;
        };
    }, []);

    const preciosByPlayers = useMemo(() => {
        return precios.reduce((acc, precio) => {
            const cantidad = getPriceAmount(precio.cantidad);
            const precioUnitario = getPriceAmount(precio.precio);

            if (cantidad && precioUnitario) {
                acc[cantidad] = precioUnitario;
            }

            return acc;
        }, {});
    }, [precios]);

    const giftCardOptions = useMemo(() => {
        return GIFT_CARD_PLAYER_OPTIONS.map((option) => {
            const unitPrice = preciosByPlayers[option.players];

            return {
                ...option,
                amount: unitPrice ? unitPrice * option.players : option.fallbackAmount,
            };
        });
    }, [preciosByPlayers]);

    const selectedGiftCard = giftCardOptions.find((option) => option.players === selectedPlayers) || giftCardOptions[0];
    const monto = selectedGiftCard.amount;

    const formatearFecha = (fecha) => {
        if (!fecha) return t('step1.placeholders.deliveryDate');

        return new Intl.DateTimeFormat("es-AR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
        }).format(fecha);
    };

    const nextStep = () => {
        if (!NAME_REGEX.test(nombreDestinatario.trim()) || !EMAIL_REGEX.test(emailDestinatario) || !fechaDeEntrega) {
            setDataError(prev => ({
                ...prev,
                nombreDestinatario: !NAME_REGEX.test(nombreDestinatario.trim()),
                emailDestinatario: !EMAIL_REGEX.test(emailDestinatario),
                fechaDeEntrega: !fechaDeEntrega,
            }));
            return;
        }

        setDataError(prev => ({
            ...prev,
            nombreDestinatario: false,
            emailDestinatario: false,
            fechaDeEntrega: false,
        }));
        setStep(2);
    }

    const checkoutPago = async () => {
        if (!NAME_REGEX.test(nombreCliente.trim()) || !NAME_REGEX.test(apellidoCliente.trim()) || !EMAIL_REGEX.test(emailCliente) || !PHONE_REGEX.test(telefonoCliente) || direccionCliente.trim().length < 5) {
            setDataError(prev => ({
                ...prev,
                nombreCliente: !NAME_REGEX.test(nombreCliente.trim()),
                apellidoCliente: !NAME_REGEX.test(apellidoCliente.trim()),
                emailCliente: !EMAIL_REGEX.test(emailCliente),
                telefonoCliente: !PHONE_REGEX.test(telefonoCliente),
                direccionCliente: direccionCliente.trim().length < 5,
            }));
            return;
        }
        try {
            const res = await fetch("/api/create-preference", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    price: monto,
                    selectedPlayers,
                    nombreCliente,
                    apellidoCliente,
                    emailCliente,
                    telefonoCliente,
                    direccionCliente,

                    nombreDestinatario,
                    emailDestinatario,
                    fechaDeEntrega,
                }),
            });

            const data = await res.json();
            if (!res.ok || !data.init_point) {
                setShowError(true);
                return;
            }

            window.location.href = data.init_point;

        } catch (error) {
            console.error("Error al crear pago:", error);
            setShowError(true);
        }
    }

    return (
        <section id="giftCardComponent">

            {
                showError && <div id="giftCardComponentError">
                    <article>
                        <button onClick={() => setShowError(false)}><RxCross1 /></button>
                        <p>{errors.messageLine1} <br />
                            {errors.messageLine2}</p>
                        <button onClick={() => setShowError(false)}>{errors.accept}</button>
                    </article>
                </div>
            }

            {step == 1 && <div id="giftCardComponentStep1">
                <div id="giftCardComponentStep1Container">
                    <h2>{t('step1.title')}</h2>
                    <p>{t('step1.subtitle')}</p>
                    <div id="seleccionarCantidadContainer">
                        {giftCardOptions.map((option) => (
                            <article key={option.players}>
                                <p
                                    style={{ backgroundColor: selectedPlayers == option.players ? "#FFB9F4" : "#fff" }}
                                    onClick={() => setSelectedPlayers(option.players)}
                                >
                                    {formatPrice(option.amount)}
                                </p>
                                <p>{option.players} <FaUsers /></p>
                            </article>
                        ))}
                    </div>
                    <p><b>{t('step1.recipientTitle')}</b></p>
                    <form>
                        <input style={{ border: dataError.nombreDestinatario ? '3px solid #F8773D' : null }} type="text" name="nombre-destinario" placeholder={t('step1.placeholders.recipientName')} id="nombre-destinario" value={nombreDestinatario} onChange={(e) => setNombreDestinatario(e.target.value)} />
                        {dataError.nombreDestinatario && <label htmlFor="nombre-destinario">{errors.required}</label>}
                        <input style={{ border: dataError.emailDestinatario ? '3px solid #F8773D' : null }} type="text" name="email-destinario" placeholder={t('step1.placeholders.recipientEmail')} id="email-destinario" value={emailDestinatario} onChange={(e) => setEmailDestinatario(e.target.value)} />
                        {dataError.emailDestinatario && <label htmlFor="email-destinario">{errors.required}</label>}
                    </form>
                    <div id="fechaDeEntregaSelect">
                        <button style={{ border: dataError.fechaDeEntrega ? '3px solid #F8773D' : null }} id="fechaDeEntregaSelectDropButton" type="button" onClick={() => setShowCalendar(!showCalendar)}>
                            <span style={{ color: !fechaDeEntrega ? 'null' : '#000' }}>{formatearFecha(fechaDeEntrega)}</span>
                            <IoIosArrowDown style={{ transform: showCalendar ? "rotate(180deg)" : "rotate(0deg)" }} />
                        </button>
                        {dataError.fechaDeEntrega && <label htmlFor="email-destinario">{errors.required}</label>}
                        {showCalendar && (
                            <CalendarComponent fechaDeEntrega={fechaDeEntrega} setFechaDeEntrega={setFechaDeEntrega} setShowCalendar={setShowCalendar} />
                        )}
                    </div>
                    <button onClick={nextStep} id="buttonNextStep">{t('step1.button')}</button>
                </div>
                <Image src={"/gift-card/gift-card.png"} alt={t('imageAlt')} width={1000} height={1000} />
            </div>}

            {
                step == 2 && <div id="giftCardComponentStep2">
                    <div id="giftCardComponentStep2Datos">
                        <h2>{t('step2.title')}</h2>
                        <p>{t('step2.payment')}</p>
                        <p>
                            <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M14.82 21.9719C14.4983 21.9753 14.188 21.854 13.9543 21.6336C13.7207 21.4132 13.5822 21.1109 13.568 20.7906C13.5653 20.7346 13.56 20.5839 13.4307 20.5839C13.3773 20.5839 13.332 20.6146 13.28 20.6626C13.1307 20.7999 12.9413 20.9373 12.6667 20.9373C12.5267 20.9343 12.3886 20.9044 12.26 20.8493C11.5467 20.5639 11.5373 20.0786 11.5653 19.8826C11.5733 19.8319 11.5747 19.7759 11.5387 19.7359L11.496 19.6959H11.4507C11.4147 19.6959 11.3773 19.7119 11.3267 19.7479C11.1521 19.8803 10.9405 19.9549 10.7213 19.9613C10.6057 19.9601 10.4913 19.9375 10.384 19.8946C9.44 19.5346 9.51733 18.6573 9.56133 18.3933C9.56845 18.3382 9.55511 18.2973 9.52133 18.2706L9.45467 18.2173L9.392 18.2746C9.21111 18.4483 8.96977 18.5453 8.71867 18.5453C8.46075 18.546 8.21311 18.4446 8.03011 18.2633C7.84711 18.0821 7.74373 17.8358 7.74267 17.5786C7.74267 17.0453 8.18 16.6159 8.71867 16.6159C9.204 16.6159 9.61867 16.9759 9.68 17.4559L9.71467 17.7159L9.86133 17.4959C9.87467 17.4719 10.2707 16.8826 10.9973 16.8826C11.1333 16.8826 11.2773 16.9039 11.4187 16.9493C11.9973 17.1226 12.096 17.6426 12.1107 17.8559C12.1213 17.9813 12.2107 17.9893 12.2307 17.9893C12.28 17.9893 12.316 17.9573 12.3413 17.9293C12.4349 17.8334 12.5469 17.7575 12.6706 17.7059C12.7943 17.6544 12.9272 17.6283 13.0613 17.6293C13.2329 17.6293 13.4116 17.6693 13.5973 17.7493C14.5173 18.1399 14.1027 19.2933 14.096 19.3053C14.0187 19.4973 14.0147 19.5813 14.0893 19.6306L14.1253 19.6479H14.152C14.192 19.6479 14.2453 19.6293 14.3307 19.6013C14.4547 19.5586 14.644 19.4946 14.82 19.4946C15.1501 19.496 15.4665 19.6267 15.701 19.8587C15.9354 20.0906 16.0691 20.4052 16.0733 20.7346C16.0712 21.0644 15.9381 21.3799 15.7031 21.6119C15.4681 21.8439 15.1505 21.9733 14.82 21.9719ZM24.556 16.4106C23.0387 15.1039 19.532 12.0906 18.5813 11.3839C18.04 10.9813 17.668 10.7679 17.344 10.6733C17.1471 10.6123 16.9422 10.5808 16.736 10.5799C16.4924 10.5799 16.2347 10.6221 15.9627 10.7066C15.3493 10.8999 14.7387 11.3799 14.1467 11.8453L14.116 11.8693C13.564 12.3013 12.996 12.7493 12.564 12.8426C12.3758 12.8851 12.1836 12.907 11.9907 12.9079C11.508 12.9079 11.0747 12.7693 10.9107 12.5639C10.884 12.531 10.9018 12.4755 10.964 12.3973L10.9747 12.3866L12.308 10.9639C13.352 9.93193 14.3413 8.95593 16.6147 8.90393H16.728C18.144 8.90393 19.5547 9.52926 19.7147 9.60259C20.9822 10.2288 22.3755 10.5589 23.7893 10.5679C25.224 10.5679 26.7067 10.2173 28.2613 9.50793C28.0854 9.36201 27.9053 9.22106 27.7213 9.08526C26.3547 9.67193 25.0507 9.96526 23.7933 9.96526C22.5107 9.96526 21.2267 9.65993 19.9827 9.05859C19.916 9.02926 18.356 8.30259 16.7293 8.29859C16.6858 8.29859 16.6431 8.29948 16.6013 8.30126C14.6893 8.34526 13.6147 9.01593 12.892 9.60259C12.188 9.61993 11.5827 9.78659 11.0413 9.93593C10.56 10.0693 10.144 10.1839 9.736 10.1826C9.56933 10.1826 9.26933 10.1693 9.24267 10.1666C8.776 10.1533 6.42267 9.58393 4.552 8.88393C4.36267 9.01726 4.17822 9.15504 3.99867 9.29726C5.95333 10.0879 8.332 10.7013 9.08133 10.7493C9.29067 10.7626 9.512 10.7853 9.736 10.7853C10.232 10.7853 10.728 10.6479 11.208 10.5146C11.492 10.4359 11.8027 10.3506 12.1307 10.2879L11.8693 10.5466L10.5133 11.9959C10.4067 12.1026 10.1747 12.3879 10.3267 12.7386C10.4059 12.8998 10.53 13.035 10.684 13.1279C11.008 13.3439 11.5867 13.4879 12.124 13.4893C12.3284 13.4893 12.5196 13.4697 12.6973 13.4306C13.2667 13.3039 13.8627 12.8333 14.496 12.3373C14.9987 11.9426 15.7133 11.4413 16.26 11.2946C16.421 11.2519 16.5867 11.2295 16.7533 11.2279C16.7957 11.2269 16.838 11.2291 16.88 11.2346C17.24 11.2799 17.5907 11.4013 18.2173 11.8639C19.3307 12.6906 24.2587 16.9506 24.3053 16.9919C24.308 16.9946 24.6227 17.2626 24.5987 17.7079C24.5893 17.9559 24.452 18.1773 24.2067 18.3293C24.0151 18.4561 23.7912 18.5255 23.5613 18.5293C23.3593 18.5289 23.1615 18.4716 22.9907 18.3639C22.972 18.3506 21.284 16.8213 20.6627 16.3066C20.564 16.2266 20.468 16.1533 20.3693 16.1533C20.3448 16.1528 20.3205 16.158 20.2983 16.1684C20.2762 16.1788 20.2566 16.1941 20.2413 16.2133C20.144 16.3333 20.2547 16.4959 20.3813 16.6053L22.3547 18.5653C22.3573 18.5653 22.6 18.7919 22.6267 19.0919C22.6418 19.4182 22.4862 19.6875 22.16 19.8999C21.9538 20.0432 21.7098 20.1225 21.4587 20.1279C21.2594 20.1272 21.0648 20.0683 20.8987 19.9586L20.6133 19.6839C20.1493 19.2188 19.669 18.7701 19.1733 18.3386C19.0773 18.2613 18.976 18.1893 18.8787 18.1893C18.8554 18.1889 18.8324 18.1932 18.8109 18.2019C18.7893 18.2106 18.7698 18.2235 18.7533 18.2399C18.7093 18.2893 18.6787 18.3773 18.7907 18.5226C18.821 18.5621 18.8544 18.5991 18.8907 18.6333L20.328 20.2306C20.3413 20.2439 20.624 20.5773 20.36 20.9119L20.3093 20.9759C20.2674 21.0212 20.2229 21.0639 20.176 21.1039C19.9307 21.3039 19.6027 21.3226 19.4733 21.3226C19.4076 21.3233 19.342 21.3179 19.2773 21.3066C19.1351 21.2826 19.0409 21.243 18.9947 21.1879L18.9773 21.1706C18.8973 21.0906 18.1747 20.3586 17.572 19.8639C17.4933 19.7973 17.3947 19.7173 17.292 19.7173C17.2679 19.7172 17.2441 19.7222 17.2221 19.7318C17.2001 19.7414 17.1803 19.7556 17.164 19.7733C17.044 19.9013 17.2227 20.0933 17.2973 20.1639L18.524 21.5013C18.5143 21.5312 18.4994 21.5592 18.48 21.5839C18.436 21.6426 18.288 21.7906 17.8413 21.8453C17.7874 21.852 17.733 21.8551 17.6787 21.8546C17.2187 21.8546 16.7293 21.6359 16.476 21.5026C16.5903 21.2626 16.6495 21.0003 16.6493 20.7346C16.6481 20.4906 16.5976 20.2493 16.501 20.0251C16.4044 19.8009 16.2636 19.5983 16.087 19.4295C15.9103 19.2607 15.7015 19.1291 15.4728 19.0425C15.2442 18.9558 15.0004 18.916 14.756 18.9253C14.788 18.4693 14.7227 17.6053 13.8267 17.2266C13.5852 17.1195 13.3243 17.0628 13.06 17.0599C12.8644 17.0599 12.6778 17.0933 12.5 17.1599C12.3128 16.8014 11.9913 16.5312 11.6053 16.4079C11.3936 16.3341 11.171 16.2958 10.9467 16.2946C10.5724 16.2946 10.2316 16.4022 9.924 16.6173C9.77843 16.4387 9.5949 16.2946 9.38667 16.1955C9.17845 16.0963 8.95074 16.0446 8.72 16.0439C8.31102 16.0445 7.91854 16.2048 7.62667 16.4906C7.244 16.2013 5.72667 15.2506 1.67067 14.3399C1.36141 14.2623 1.05379 14.1782 0.748 14.0879C0.702402 14.3056 0.668133 14.5254 0.645333 14.7466L1.53867 14.9559C5.68267 15.8653 7.05333 16.8106 7.284 16.9893C7.20512 17.1758 7.16432 17.3761 7.164 17.5786C7.16505 17.8053 7.21612 18.0291 7.31358 18.2339C7.41103 18.4387 7.55248 18.6196 7.72787 18.7637C7.90326 18.9078 8.10829 19.0115 8.32839 19.0675C8.54848 19.1236 8.77824 19.1305 9.00133 19.0879C9.12933 19.7106 9.54267 20.1826 10.1733 20.4253C10.3497 20.4942 10.5372 20.5303 10.7267 20.5319C10.8467 20.5319 10.9649 20.5168 11.0813 20.4866C11.196 20.7799 11.4573 21.1439 12.044 21.3773C12.2373 21.4573 12.4441 21.4999 12.6533 21.5026C12.816 21.5026 12.9738 21.4746 13.1267 21.4186C13.2662 21.7513 13.5014 22.0353 13.8025 22.2349C14.1036 22.4344 14.4572 22.5406 14.8187 22.5399C15.312 22.5426 15.7867 22.3439 16.132 21.9933C16.4267 22.1546 17.0493 22.4479 17.6827 22.4479C17.7627 22.4488 17.8404 22.4444 17.916 22.4346C18.5427 22.3559 18.8347 22.1146 18.968 21.9253C18.9921 21.8924 19.0135 21.8576 19.032 21.8213C19.1787 21.8639 19.344 21.8986 19.5293 21.8986C19.8693 21.8986 20.1973 21.7839 20.5293 21.5453C20.8547 21.3133 21.0867 20.9799 21.1213 20.6959V20.6826C21.2324 20.7057 21.344 20.7173 21.456 20.7173C21.8093 20.7173 22.1587 20.6079 22.4867 20.3946C23.1267 19.9813 23.236 19.4413 23.2253 19.0879C23.449 19.1342 23.6796 19.1351 23.9036 19.0907C24.1276 19.0463 24.3404 18.9574 24.5293 18.8293C24.7185 18.7159 24.878 18.559 24.9944 18.3716C25.1108 18.1842 25.1808 17.9718 25.1987 17.7519C25.2218 17.4465 25.1471 17.1416 24.9853 16.8813C26.0573 16.4253 28.5 15.5439 31.3787 14.9039C31.3604 14.6839 31.3306 14.4649 31.2893 14.2479C28.9813 14.7519 26.727 15.4752 24.5573 16.4079L24.556 16.4106ZM31.3867 15.3933C31.3867 20.7626 24.4987 25.1173 16.004 25.1173C7.50933 25.1173 0.62 20.7626 0.62 15.3933C0.62 10.0239 7.50667 5.66926 16.0053 5.66926C24.5 5.66926 31.3867 10.0226 31.3867 15.3933ZM32 15.3986C32 9.70259 24.8347 5.05859 16 5.05859C7.16533 5.05859 0.00266667 9.70259 0.00266667 15.3999L0 16.0053C0 22.0493 6.26 26.9426 15.9987 26.9426C25.7947 26.9426 31.9987 22.0493 31.9987 16.0039L32 15.3986Z" fill="#0A001A" />
                            </svg>
                            {t('step2.mercadoPago')}
                        </p>
                        <p>{redirectNotice.before} <b>{redirectNotice.bold}</b> {redirectNotice.after}</p>
                        <p>{t('step2.clientData')}</p>
                        <form>
                            <input style={{ border: dataError.nombreCliente ? '3px solid #F8773D' : null }} type="text" name="nombre-cliente" placeholder={t('step2.placeholders.name')} id="nombre-cliente" value={nombreCliente} onChange={(e) => setNombreCliente(e.target.value)} />
                            {dataError.nombreCliente && <label htmlFor="nombre-cliente">{errors.required}</label>}
                            <input style={{ border: dataError.apellidoCliente ? '3px solid #F8773D' : null }} type="text" name="apellido-cliente" placeholder={t('step2.placeholders.lastName')} id="apellido-cliente" value={apellidoCliente} onChange={(e) => setApellidoCliente(e.target.value)} />
                            {dataError.apellidoCliente && <label htmlFor="apellido-cliente">{errors.required}</label>}
                            <input style={{ border: dataError.emailCliente ? '3px solid #F8773D' : null }} type="text" name="email-cliente" placeholder={t('step2.placeholders.email')} id="email-cliente" value={emailCliente} onChange={(e) => setEmailCliente(e.target.value)} />
                            {dataError.emailCliente && <label htmlFor="email-cliente">{errors.required}</label>}
                            <input style={{ border: dataError.telefonoCliente ? '3px solid #F8773D' : null }} type="text" name="telefono-cliente" placeholder={t('step2.placeholders.phone')} id="telefono-cliente" value={telefonoCliente} onChange={(e) => setTelefonoCliente(e.target.value)} />
                            {dataError.telefonoCliente && <label htmlFor="telefono-cliente">{errors.required}</label>}
                            <input style={{ border: dataError.direccionCliente ? '3px solid #F8773D' : null }} type="text" name="direccion-cliente" placeholder={t('step2.placeholders.address')} id="direccion-cliente" value={direccionCliente} onChange={(e) => setDireccionCliente(e.target.value)} />
                            {dataError.direccionCliente && <label htmlFor="direccion-cliente">{errors.required}</label>}
                        </form>
                        <button onClick={checkoutPago}>{t('step2.button')}</button>
                    </div>
                    <div id="giftCardComponentStep2Resumen">
                        <h2>{t('step2.title')}</h2>
                        <p>{t('step2.summaryTitle')}</p>
                        <div>
                            <Image src={'/gift-card/gift-card.png'} alt={t('imageAlt')} width={300} height={300} />
                            <div>
                                <h3>{t('step2.product')}</h3>
                                <p><span>{formatPrice(monto)}</span>{selectedPlayers} <FaUsers /></p>
                            </div>
                        </div>
                        <p>{t('step2.recipient')} {nombreDestinatario}</p>
                        <p>{t('step2.recipientEmail')} {emailDestinatario}</p>
                        <p>{t('step2.subtotal')} <span>{formatPrice(monto)}</span></p>
                        <p>{t('step2.total')} <span>{formatPrice(monto)}</span></p>
                    </div>
                </div>
            }

            {
                step == 3 && <div id="giftCardComponentStep3">
                    <div>
                        <h3>{t('step3.title').split('\n')[0]} <br />{t('step3.title').split('\n')[1]} <br />{t('step3.title').split('\n')[2]}</h3>
                        <Link href={'/'}>{t('step3.button')}</Link>
                    </div>
                    <Image src={'/gift-card/gift-card.png'} alt={t('imageAlt')} width={1000} height={1000} />
                </div>
            }
        </section>
    );
};
