"use client";
import { useEffect } from "react";
import { trackJourney } from "@/app/lib/bookingAnalytics.mjs";

// Also runs on client-side navigation, unlike a page-load trigger in GTM.
export function TrackRoomView({ roomKey }) {
    useEffect(() => {
        trackJourney("view_item", { roomKey });
    }, [roomKey]);
    return null;
}
