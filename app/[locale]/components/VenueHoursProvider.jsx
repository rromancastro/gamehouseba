"use client";

import {createContext, useContext, useEffect, useState} from 'react';
import {DEFAULT_VENUE_HOURS, validateVenueHours} from '@/app/lib/venueHoursModel.mjs';

const VenueHoursContext = createContext(DEFAULT_VENUE_HOURS);
export const useVenueHours = () => useContext(VenueHoursContext);

export function VenueHoursProvider({initialHours, children}) {
  const [hours, setHours] = useState(initialHours);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch('/api/venue-hours', {cache: 'no-store', signal: controller.signal});
        if (!response.ok) return;
        const data = await response.json();
        setHours(validateVenueHours(data.hours));
      } catch { /* Keep the last available configuration when offline. */ }
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('venue-hours-updated', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('venue-hours-updated', refresh);
    };
  }, []);
  return <VenueHoursContext.Provider value={hours}>{children}</VenueHoursContext.Provider>;
}
