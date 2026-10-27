import "./segmentControl.scss";
export const SegmentControl = ({ options, value, onChange, label }) => (
  <div className="segment-control" role="group" aria-label={label}>
    {options.map((o) => (
      <button
        type="button"
        key={o}
        aria-pressed={value === o}
        className={value === o ? "active" : ""}
        onClick={() => onChange(o)}
      >
        {o}
      </button>
    ))}
  </div>
);
