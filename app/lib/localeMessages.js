import { notFound } from "next/navigation";
import englishMessages from "@/messages/en.json";
import spanishMessages from "@/messages/es.json";

export const supportedLocales = ["es", "en"];

const messagesByLocale = {
    es: spanishMessages,
    en: englishMessages,
};

export const getLocaleMessages = (locale) => {
    const messages = messagesByLocale[locale];

    if (!messages) notFound();

    return messages;
};
