/** Opening band of every inner page: title and intro over the label's mountains.
    `night` swaps the pale range for the navy one. */
export function PageHead({
  title,
  intro,
  back,
  night = false,
  children,
}: {
  title: React.ReactNode;
  intro?: React.ReactNode;
  back?: { href: string; label: string };
  night?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={night ? "page-head page-head-night" : "page-head"}>
      <img
        className="page-head-range"
        src={`/brand/mountains-${night ? "night" : "day"}.webp`}
        alt=""
        width={2400}
        height={549}
        decoding="async"
      />
      <div className="page-head-copy">
        {back && <a className="page-back" href={back.href}>{back.label}</a>}
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
        {children}
      </div>
    </div>
  );
}
