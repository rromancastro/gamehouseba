export const metadata = { robots: { index: false, follow: false } };
export default function InternalAppLayout({ children }) {
  return (
    <html lang="es-AR">
      <body style={{ margin: 0, background: "#0a0a09" }}>{children}</body>
    </html>
  );
}
