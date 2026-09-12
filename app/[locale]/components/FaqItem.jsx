"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IoIosArrowDown } from "react-icons/io";

export const FaqItem = ({ question, children, id: articleId, showArrow = true }) => {
    const answerId = useId();
    const articleRef = useRef(null);
    const questionRef = useRef(null);
    const answerRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [heights, setHeights] = useState(null);

    useEffect(() => {
        const measure = () => {
            const style = getComputedStyle(articleRef.current);
            const questionHeight = questionRef.current.getBoundingClientRect().height;
            const answerHeight = answerRef.current.getBoundingClientRect().height;
            const gap = parseFloat(style.rowGap) || 0;
            setHeights({ closed: questionHeight, open: questionHeight + gap + answerHeight });
        };
        const observer = new ResizeObserver(measure);
        observer.observe(questionRef.current);
        observer.observe(answerRef.current);
        measure();
        return () => observer.disconnect();
    }, []);

    const toggle = () => setOpen(value => !value);

    return (
        <article ref={articleRef} id={articleId}
            style={heights ? { height: open ? heights.open : heights.closed } : undefined}
            onPointerEnter={(event) => {
                if (event.pointerType === 'mouse') setOpen(true);
            }}
            onPointerLeave={(event) => {
                if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setOpen(false);
            }}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}>
            <p ref={questionRef} role="button" tabIndex={0} aria-expanded={open}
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
            <p ref={answerRef} id={answerId} inert={!open} aria-hidden={!open}
                style={{ flexShrink: 0 }}>
                {children}
            </p>
        </article>
    );
};
