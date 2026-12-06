// Build-time published catalog snapshot. No database, sessions, or private records.
import snapshot from '@/data/catalog.json';
import { productSchema, settingsSchema, shopVariants } from './catalog';
import { articleSchema } from './research';
export const products = () => snapshot.products.map(p => productSchema.parse(p));
export const shopProducts = () => shopVariants(products());
export const settings = () => settingsSchema.parse(snapshot.settings);
export const researchArticles = () => snapshot.articles.map(a => articleSchema.parse(a));
export const researchArticle = (id: string) => {
  const article = researchArticles().find(a => a.productId === id);
  return article ? { article } : null;
};

// Supplied report metadata; authenticity and inventory applicability are not independently verified.
export const reports = () => snapshot.reports.map(({pdf: _pdf, preview: _preview, sourceFilename: _source, ...report}) => report);
