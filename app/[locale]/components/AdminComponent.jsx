"use client";

import { listenAuthState, loginWithEmail, logout } from "@/app/lib/auth";
import { deleteDocument, getDocuments, updateDocument } from "@/app/lib/firestore";
import { useEffect, useState } from "react";

const giftCardFields = [
    ["codigo-gift-card", "Codigo"],
    ["nombre-cliente", "Nombre cliente"],
    ["apellido-cliente", "Apellido cliente"],
    ["email-cliente", "Email cliente"],
    ["telefono-cliente", "Telefono cliente"],
    ["direccion-cliente", "Direccion cliente"],
    ["nombre-destinatario", "Nombre destinatario"],
    ["email-destinatario", "Email destinatario"],
    ["fecha-compra", "Fecha compra"],
    ["fecha-activacion", "Fecha activacion", "fecha-entrega"],
    ["email-comprador-enviado", "Email comprador enviado"],
    ["email-comprador-error", "Error email comprador"],
    ["email-destinatario-enviado", "Email destinatario enviado"],
    ["email-destinatario-error", "Error email destinatario"],
];

const precioFields = [
    ["cantidad", "Cantidad"],
    ["precio", "Precio unitario"],
];

const formatFieldValue = (value) => {
    if (!value) return "-";
    if (typeof value?.toDate === "function") {
        return value.toDate().toLocaleDateString("es-AR");
    }
    if (value instanceof Date) {
        return value.toLocaleDateString("es-AR");
    }

    return String(value);
};

const getFirebaseErrorMessage = (error, fallbackMessage) => {
    if (error?.code === "permission-denied") return fallbackMessage;

    return error?.message || fallbackMessage;
};

export const AdminComponent = () => {
    const [correo, setCorreo] = useState("");
    const [password, setPassword] = useState("");
    const [user, setUser] = useState(null);
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const [settings, setSettings] = useState("gift-cards");

    const [giftCards, setGiftCards] = useState([]);
    const [isLoadingGiftCards, setIsLoadingGiftCards] = useState(false);
    const [giftCardsError, setGiftCardsError] = useState("");
    const [deletingGiftCardId, setDeletingGiftCardId] = useState("");

    const [precios, setPrecios] = useState([]);
    const [isLoadingPrecios, setIsLoadingPrecios] = useState(false);
    const [preciosError, setPreciosError] = useState("");
    const [savingPrecioId, setSavingPrecioId] = useState("");
    const [precioSuccess, setPrecioSuccess] = useState("");

    useEffect(() => {
        const unsubscribe = listenAuthState((currentUser) => {
            setUser(currentUser);
            setIsCheckingAuth(false);
        });

        return () => unsubscribe();
    }, []);

    useEffect(() => {
        if (!user) {
            setGiftCards([]);
            setPrecios([]);
            setGiftCardsError("");
            setPreciosError("");
            return;
        }

        let isMounted = true;

        const getGiftCards = async () => {
            try {
                setIsLoadingGiftCards(true);
                setGiftCardsError("");
                const docs = await getDocuments("gift-cards", {
                    orderBy: "fecha-compra",
                    direction: "desc",
                });

                if (isMounted) {
                    setGiftCards(docs);
                }
            } catch (firebaseError) {
                if (isMounted) {
                    setGiftCardsError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para ver las gift cards."));
                }
            } finally {
                if (isMounted) {
                    setIsLoadingGiftCards(false);
                }
            }
        };

        getGiftCards();

        const getPrecios = async () => {
            try {
                setIsLoadingPrecios(true);
                setPreciosError("");
                const docs = await getDocuments("precios");

                if (isMounted) {
                    setPrecios(docs.map((doc) => ({
                        ...doc,
                        precio: doc.precio ?? "",
                    })));
                }
            } catch (firebaseError) {
                if (isMounted) {
                    setPreciosError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para ver los precios."));
                }
            } finally {
                if (isMounted) {
                    setIsLoadingPrecios(false);
                }
            }
        };

        getPrecios();

        return () => {
            isMounted = false;
        };
    }, [user]);

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setIsLoading(true);
            setError("");
            await loginWithEmail(correo.trim(), password);
        } catch (firebaseError) {
            setError(getFirebaseErrorMessage(firebaseError, "No se pudo iniciar sesion."));
        } finally {
            setIsLoading(false);
        }
    };

    const updatePrecioField = (precioId, fieldName, value) => {
        setPrecios((currentPrecios) => currentPrecios.map((precio) => {
            if (precio.id !== precioId) return precio;

            return {
                ...precio,
                [fieldName]: value,
            };
        }));
    };

    const deleteGiftCard = async (giftCard) => {
        const code = formatFieldValue(giftCard["codigo-gift-card"]);
        const shouldDelete = window.confirm(`Seguro que queres eliminar la gift card ${code}?`);

        if (!shouldDelete) return;

        try {
            setDeletingGiftCardId(giftCard.id);
            setGiftCardsError("");

            await deleteDocument("gift-cards", giftCard.id);

            setGiftCards((currentGiftCards) => (
                currentGiftCards.filter((currentGiftCard) => currentGiftCard.id !== giftCard.id)
            ));
        } catch (firebaseError) {
            setGiftCardsError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para eliminar esta gift card."));
        } finally {
            setDeletingGiftCardId("");
        }
    };

    const savePrecio = async (precio) => {
        const precioNumerico = Number(precio.precio);

        if (!Number.isFinite(precioNumerico) || precioNumerico <= 0) {
            setPreciosError("El precio tiene que ser un numero mayor a 0.");
            return;
        }

        try {
            setSavingPrecioId(precio.id);
            setPreciosError("");
            setPrecioSuccess("");

            await updateDocument("precios", precio.id, {
                precio: precioNumerico,
            });

            setPrecios((currentPrecios) => currentPrecios.map((currentPrecio) => {
                if (currentPrecio.id !== precio.id) return currentPrecio;

                return {
                    ...currentPrecio,
                    precio: precioNumerico,
                };
            }));
            setPrecioSuccess("Precio guardado correctamente.");
        } catch (firebaseError) {
            setPreciosError(getFirebaseErrorMessage(firebaseError, "No tenes permisos para guardar este precio."));
        } finally {
            setSavingPrecioId("");
        }
    };

    if (isCheckingAuth) {
        return (
            <div id="adminComponentLogin">
                <p>GAME HOUSE</p>
                <h1>Panel de administracion</h1>
                <span>Cargando...</span>
            </div>
        );
    }

    if (user) {
        return (
            <div id="adminComponentMain">
                <aside>
                    <div>
                        <p>GAME HOUSE</p>
                        <span>{user.email}</span>
                    </div>
                    <div className="adminAsideMenu">
                        <button
                            className={settings === "gift-cards" ? "active" : ""}
                            onClick={() => setSettings("gift-cards")}
                        >
                            Gift-Cards
                        </button>
                        <button
                            className={settings === "precios" ? "active" : ""}
                            onClick={() => setSettings("precios")}
                        >
                            Precios
                        </button>
                    </div>
                    <button onClick={logout}>
                        Cerrar sesion
                    </button>
                </aside>
                {
                    settings === "gift-cards" && (
                        <div id="adminGiftCards">
                            <h1>Gift-Cards</h1>
                            <p>Lista de Gift-Cards registradas:</p>

                            {isLoadingGiftCards && <p>Cargando gift cards...</p>}
                            {giftCardsError && <span>{giftCardsError}</span>}
                            {!isLoadingGiftCards && !giftCardsError && giftCards.length === 0 && (
                                <p>No hay gift cards registradas.</p>
                            )}

                            <div id="adminGiftCardsList">
                                {giftCards.map((giftCard) => (
                                    <article key={giftCard.id}>
                                        <h2>{formatFieldValue(giftCard["codigo-gift-card"])}</h2>
                                        <div>
                                            {giftCardFields.map(([fieldName, label, fallbackFieldName]) => (
                                                <p key={fieldName}>
                                                    <span>{label}</span>
                                                    <b>{formatFieldValue(giftCard[fieldName] ?? giftCard[fallbackFieldName])}</b>
                                                </p>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            className="deleteGiftCardButton"
                                            disabled={deletingGiftCardId === giftCard.id}
                                            onClick={() => deleteGiftCard(giftCard)}
                                        >
                                            {deletingGiftCardId === giftCard.id ? "Eliminando..." : "Eliminar gift card"}
                                        </button>
                                    </article>
                                ))}
                            </div>
                        </div>
                    )
                }

                {
                    settings === "precios" && (
                        <div id="adminPrecios">
                            <h1>Precios</h1>
                            <p>Lista de precios registrados:</p>

                            {isLoadingPrecios && <p>Cargando precios...</p>}
                            {preciosError && <span>{preciosError}</span>}
                            {!isLoadingPrecios && !preciosError && precios.length === 0 && (
                                <p>No hay precios registrados.</p>
                            )}

                            <div id="adminPreciosList">
                                {precios.map((precio) => (
                                    <article key={precio.id}>
                                        <h2>{formatFieldValue(precio["cantidad"])}</h2>
                                        <div>
                                            {precioFields.map(([fieldName, label]) => (
                                                <p key={fieldName}>
                                                    {fieldName === "precio" ? (
                                                        <>
                                                            <label htmlFor={`${precio.id}-${fieldName}`}>{label}</label>
                                                            <input
                                                                id={`${precio.id}-${fieldName}`}
                                                                type="number"
                                                                min="1"
                                                                value={precio[fieldName]}
                                                                onChange={(e) => updatePrecioField(precio.id, fieldName, e.target.value)}
                                                            />
                                                        </>
                                                    ) : (
                                                        <>
                                                            <span>{label}</span>
                                                            <b>{formatFieldValue(precio[fieldName])}</b>
                                                        </>
                                                    )}
                                                </p>
                                            ))}
                                        </div>
                                        <button
                                            type="button"
                                            disabled={savingPrecioId === precio.id}
                                            onClick={() => savePrecio(precio)}
                                        >
                                            {savingPrecioId === precio.id ? "Guardando..." : "Guardar cambios"}
                                        </button>
                                    </article>
                                ))}
                            </div>
                            {precioSuccess && <p>{precioSuccess}</p>}
                        </div>
                    )
                }
            </div>
        );
    }

    return (
        <div id="adminComponentLogin">
            <p>GAME HOUSE</p>
            <h1>Panel de administracion</h1>
            <form onSubmit={handleSubmit}>
                <input
                    type="email"
                    name="correo"
                    id="correo"
                    placeholder="Correo"
                    value={correo}
                    onChange={(e) => setCorreo(e.target.value)}
                />
                <input
                    type="password"
                    name="password"
                    id="password"
                    placeholder="Contrasena"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                />
                {error && <span>{error}</span>}
                <button type="submit" disabled={isLoading}>
                    {isLoading ? "Ingresando..." : "Iniciar sesion"}
                </button>
            </form>
        </div>
    );
};
