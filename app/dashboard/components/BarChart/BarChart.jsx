import "./barChart.scss";
export const BarChart = ({ labels, series, max, compact = false, showValues = false, daily = false }) => {
  const ceiling =
    max ||
    Math.max(
      1,
      Math.ceil(
        Math.max(
          0,
          ...series.flatMap((s) => s.values.filter(Number.isFinite)),
        ) * (compact ? 1.15 : 1) / 10,
      ) * 10,
    );
  return (
    <div className={"bar-chart " + (compact ? "compact " : "") + (showValues ? "show-values " : "") + (daily ? "daily-chart" : "")} style={daily ? {"--chart-days":labels.length} : undefined}>
      <div className="chart-legend">
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="chart-scroll">
        <div className="chart-plot">
          <div className="chart-grid">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i}>
                <span>
                  {Math.round((ceiling * (6 - i)) / 6).toLocaleString("es-AR")}
                </span>
              </div>
            ))}
          </div>
          <div className="chart-columns">
            {labels.map((label, i) => (
              <div className="chart-column" key={label}>
                <div className="chart-bars">
                  {series.map((s) => (
                    <div
                      key={s.name}
                      className="chart-bar"
                      style={{
                        height: ((s.values[i] || 0) / ceiling) * 100 + "%",
                        background: s.color,
                      }}
                      title={
                        label +
                        " · " +
                        s.name +
                        ": " +
                        (s.values[i] == null ? "Sin importar" : s.values[i])
                      }
                    >
                      <span>{(showValues || compact) && Number.isFinite(s.values[i]) ? s.values[i].toLocaleString("es-AR") : ""}</span>
                    </div>
                  ))}
                </div>
                <span className="chart-label">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
