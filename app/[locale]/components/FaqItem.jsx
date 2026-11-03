"use client";

import { useId, useState } from "react";
import { IoIosArrowDown } from "react-icons/io";

export const FaqItem = ({ question, children, id: articleId, showArrow = true }) => {
    const answerId = useId();
    const [open, setOpen] = useState(false);

    const toggle = () => setOpen(value => !value);

    return (
        <article id={articleId}
            style={{ display: "grid", height: "auto", gridTemplateRows: open ? "auto 1fr" : "auto 0fr",
                rowGap: open ? undefined : 0, transition: "grid-template-rows .5s ease-in-out, row-gap .5s ease-in-out" }}
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setOpen(true);
            }}
            onPointerLeave={(event) => {
                if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setOpen(false);
            }}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}>
            <p role="button" tabIndex={0} aria-expanded={open}
                aria-controls={answerId} style={{ flexShrink: 0 }}
                onClick={toggle}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        toggle();
                    }
                    if (event.key === 'Escape') setOpen(false);
                }}>
                {question} {showArrow && <IoIosArrowDown color="#C6EF4C" aria-hidden="true"
                    style={{ rotate: open ? '180deg' : '0deg', transition: 'rotate .5s ease-in-out' }} />}
            </p>
            <p id={answerId} inert={!open} aria-hidden={!open}
                style={{ minHeight: 0, overflow: "hidden", margin: 0 }}>
                {children}
            </p>
        </article>
    );
};
