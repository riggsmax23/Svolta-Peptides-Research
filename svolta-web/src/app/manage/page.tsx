import { pageMetadata } from '@/lib/site-content';
export const metadata = pageMetadata('/manage', 'Owner Dashboard', 'Private Svolta owner dashboard.', true);
import { OrderManager } from '@/components/order-manager';

// svoltapeptides.com/manage opens the dashboard (orders first).
export default OrderManager;
