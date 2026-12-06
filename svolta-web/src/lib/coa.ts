export type CoaReport = {
  id: string;
  productId: string;
  strengthMg: number;
  identity: string;
  batch: string;
  reportNumber: string;
  lab: string;
  searchCode?: string;
  purity?: string;
  netContentMg?: string;
  certifiedDate?: string;
  current?: boolean;
};
export const coaAsset = (
  id: string,
  kind: "pdf" | "preview",
  download = false,
) =>
  `/api/coa/${encodeURIComponent(id)}/${kind}/${download ? "?download=1" : ""}`;
export function reportsForStrength(reports: CoaReport[], strength: number) {
  return reports.filter(report => report.strengthMg === strength);
}
