export function ProductDocumentation({ productId }: { productId: string }) {
 return <section id="documentation" className="transparency"><div><span className="eyebrow">BATCH DOCUMENTATION / {productId.toUpperCase()}</span><h2>Read the original report.</h2><p>Select a vial strength above to view its supplied batch reports. Each report applies only to its identified sample, strength and batch. Authenticity and applicability to Svolta inventory have not been independently confirmed.</p></div><a className="button outline" href="/coa/">View all COAs ↗</a></section>;
}
