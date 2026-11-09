import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Loaded only as the desktop review section approaches the viewport.
export function animateHomeReviews(section) {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add("(min-width: 1252px) and (prefers-reduced-motion: no-preference)", () => {
        const cards = section.querySelectorAll(".sixthSectionCard");
        const timeline = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
                trigger: section,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
                invalidateOnRefresh: true,
            },
        });
        // The previous scroll animation used these same progress intervals.
        const steps = [
            { card: cards[4], at: 0.10, x: -0.45, y: 0.30 },
            { card: cards[3], at: 0.20, x: 0.45, y: -0.10 },
            { card: cards[2], at: 0.30, x: -0.42, y: -0.20 },
            { card: cards[1], at: 0.40, x: 0.45, y: 0.32 },
            { card: cards[0], at: 0.50, x: -0.02, y: -0.30 },
        ];
        // Keep the timeline normalized to the full scroll progress range.
        timeline.to({}, { duration: 1 }, 0);
        steps.forEach(({ card, at, x, y }, index) => {
            const scaleDuration = index === 4 ? 0.02 : 0.05;
            timeline.fromTo(card, {
                x: () => x * window.innerWidth + (x < 0 ? 80 : -80),
                y: () => y * window.innerHeight - 80,
                scale: 160 / 360,
            }, { x: 0, y: 0, duration: 0.05 }, at);
            timeline.to(card, { scale: 1, duration: scaleDuration }, at + 0.05);
            timeline.fromTo(card.querySelectorAll(".sixthSectionCardImage, .sixthSectionCardContent"),
                { opacity: 0 }, { opacity: 1, duration: index === 4 ? 0.01 : 0.05 },
                index === 4 ? 0.56 : at + 0.10);
        });
        timeline.fromTo(section.querySelector("#homeSixthSectionContentText"),
            { opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.56);
    }, section);
    return () => media.revert();
}
