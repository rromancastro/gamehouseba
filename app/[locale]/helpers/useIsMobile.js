'use client';
import { useEffect, useState } from 'react';

export function useIsMobile(value) {
  const [isLess, setIsLess] = useState(false);

  useEffect(() => {
    const checkWidth = () => {
      setIsLess(window.innerWidth < value);
    };

    checkWidth(); // inicial
    window.addEventListener('resize', checkWidth);

    return () => window.removeEventListener('resize', checkWidth);
  }, [value]);

  return isLess;
}