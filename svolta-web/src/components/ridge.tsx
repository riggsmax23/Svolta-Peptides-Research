// The skyline traced from the mountains on the Svolta vial label.
const SKYLINE = "L30 345 120 308 205 268 300 218 345 222 385 212 450 180 520 148 560 157 600 160 660 125 730 84 760 90 820 118 875 130 940 95 1000 68 1055 34 1100 75 1160 100 1215 135 1265 152 1310 138 1350 128 1400 140 1440 158 1495 172 1560 208 1640 248 1740 300 1800 326";
const FILL = `M0 360 ${SKYLINE} 1800 360Z`;
const LINE = `M0 350 ${SKYLINE}`;

/** Layered ridgelines that carry one section into the next, palest at the back. */
export function RidgeDivider() {
  return (
    <div className="ridge-divider" aria-hidden="true">
      {["back", "middle", "front"].map((layer) => (
        <svg key={layer} className={`ridge-${layer}`} viewBox="0 0 1800 360" preserveAspectRatio="none">
          <path d={FILL} />
        </svg>
      ))}
    </div>
  );
}

export function RidgeLine({ className = "" }: { className?: string }) {
  return (
    <svg className={`ridge-line ${className}`} viewBox="0 0 1800 360" aria-hidden="true">
      <path d={LINE} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
