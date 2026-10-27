"use client";

import { useEffect, useRef, useState } from "react";

export default function AdminReservasRoomHeader({ products, tableRef }) {
    const headerRef = useRef(null);
    const [top, setTop] = useState(0);

    useEffect(() => {
        const table = tableRef.current;
        const menu = document.querySelector("#adminReservas .adminReservasStickyMenu");
        const syncScroll = () => {
            if (headerRef.current && table) headerRef.current.scrollLeft = table.scrollLeft;
        };
        const updateOffset = () => {
            setTop(menu && getComputedStyle(menu).position === "sticky" ? menu.getBoundingClientRect().height : 0);
            syncScroll();
        };
        const observer = new ResizeObserver(updateOffset);
        if (menu) observer.observe(menu);
        if (table) observer.observe(table);
        table?.addEventListener("scroll", syncScroll, { passive: true });
        window.addEventListener("resize", updateOffset);
        updateOffset();
        return () => {
            observer.disconnect();
            table?.removeEventListener("scroll", syncScroll);
            window.removeEventListener("resize", updateOffset);
        };
    }, [tableRef, products]);

    return (
        <div className="adminReservasRoomHeader" ref={headerRef} style={{ top }}>
            <div className="adminReservasGrid" style={{
                gridTemplateColumns: `repeat(${products.length}, minmax(220px, 1fr))`,
                maxWidth: `${products.length * 280}px`,
            }}>
                {products.map((product) => (
                    <div className="adminReservasColumnHead" key={product.productId || product.id || product.productCode}>
                        {product.name || product.productCode || "Sala"}
                    </div>
                ))}
            </div>
        </div>
    );
}
