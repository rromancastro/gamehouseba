"use client";

import {createContext, useContext, useState} from 'react';

const FaqAccordionContext = createContext(null);

export function FaqAccordionProvider({children}) {
  const [openId, setOpenId] = useState(null);
  return <FaqAccordionContext.Provider value={{openId, setOpenId}}>{children}</FaqAccordionContext.Provider>;
}

export function useFaqAccordion() {
  const context = useContext(FaqAccordionContext);
  if (!context) throw Error('Las preguntas deben estar dentro de FaqAccordionProvider.');
  return context;
}

export function useFaqItemState(id) {
  const {openId, setOpenId} = useFaqAccordion();
  const setOpen = value => setOpenId(current => {
    const isOpen = current === id;
    const nextOpen = typeof value === 'function' ? value(isOpen) : value;
    return nextOpen ? id : isOpen ? null : current;
  });
  return [openId === id, setOpen];
}
