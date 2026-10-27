export const months = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
export const number = (value) =>
  value == null
    ? "—"
    : value.toLocaleString("es-AR", { maximumFractionDigits: 1 });
export const money = (value) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
        maximumFractionDigits: 0,
      }).format(value);
export const pct = (value) => (value == null ? "—" : number(value) + "%");
export const periods = ["Mes", "Año", "Últimos 12 meses", "Todo"];
