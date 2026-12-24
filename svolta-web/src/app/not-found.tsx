import { PageHead } from "@/components/page-head";
export default function NotFound() {
  return (
    <div className="page page-solo">
      <PageHead title="We couldn’t find that page" intro="It may have moved, or the link may be out of date.">
        <a className="button" href="/compounds/">Shop compounds</a>
      </PageHead>
    </div>
  );
}
