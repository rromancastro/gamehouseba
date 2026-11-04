import "./loading.scss";

const cards = [
  "Reservas jugadas del mes",
  "Promedio reservas por sala",
  "Facturación",
  "Eventos",
  "Cancelaciones",
  "Ocupación",
];

export default function DashboardLoading() {
  return (
    <main className="dashboard-loading" aria-busy="true" aria-label="Dashboard de reservas">
      <p className="dashboard-loading__status" role="status">Cargando reservas y estadísticas…</p>
      <div aria-hidden="true">
        <header className="dashboard-loading__header">
          <div>
            <p className="dashboard-loading__brand">GAME HOUSE</p>
            <h1>Dashboard de reservas</h1>
            <span className="dashboard-loading__bar dashboard-loading__bar--subtitle" />
          </div>
          <div className="dashboard-loading__filters">
            <span className="dashboard-loading__bar" />
            <span className="dashboard-loading__bar" />
          </div>
        </header>
        <section>
          <div className="dashboard-loading__heading">
            <h2>Resumen</h2>
            <span className="dashboard-loading__bar" />
          </div>
          <div className="dashboard-loading__grid">
            {cards.map((label, index) => (
              <div className={`dashboard-loading__card${index === 1 ? " dashboard-loading__card--highlight" : ""}`} key={label}>
                <p>{label}</p>
                <span className="dashboard-loading__bar dashboard-loading__bar--value" />
                <span className="dashboard-loading__bar dashboard-loading__bar--detail" />
                <div className="dashboard-loading__divider" />
                {Array.from({ length: index < 3 ? 4 : 2 }, (_, row) => (
                  <div className="dashboard-loading__row" key={row}>
                    <span className="dashboard-loading__bar" />
                    <span className="dashboard-loading__bar" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
