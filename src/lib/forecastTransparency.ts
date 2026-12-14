import type { Product, RecallNotice } from '../types/tracenest';

export interface ForecastTransparencyReport {
  status: 'ready' | 'insufficient_data';
  minRequiredProducts: number;
  minRequiredNotices: number;
  productCount: number;
  publishedNoticeCount: number;
  missingBatchCount: number;
  missingWarrantyCount: number;
  inputDataSummary: string;
  methodSummary: string;
  horizonSummary: string;
  assumptions: string[];
  limitations: string[];
}

export function evaluateForecastTransparency(
  products: Product[],
  notices: RecallNotice[],
): ForecastTransparencyReport {
  const minRequiredProducts = 2;
  const minRequiredNotices = 1;
  const productCount = products.length;
  const publishedNoticeCount = notices.filter(
    (n) => n.status === 'published' || n.verificationStatus === 'verified',
  ).length;
  const missingBatchCount = products.filter(
    (p) => !p.batchNumber?.trim() && !p.lotNumber?.trim(),
  ).length;
  const missingWarrantyCount = products.filter((p) => !p.warrantyExpiryDate?.trim()).length;

  const status =
    productCount >= minRequiredProducts && publishedNoticeCount >= minRequiredNotices
      ? 'ready'
      : 'insufficient_data';

  const limitations = [
    'Deterministic heuristic index rather than an actuarial probability or OEM failure forecast.',
    'Evaluates only verified/published safety notices present in this TRACENEST registry.',
  ];
  if (missingBatchCount > 0) {
    limitations.push(
      `${missingBatchCount} item(s) lack batch or lot codes, so batch-restricted notices remain uncertain.`,
    );
  }
  if (missingWarrantyCount > 0) {
    limitations.push(
      `${missingWarrantyCount} item(s) have no recorded warranty expiry date and cannot contribute to expiry windows.`,
    );
  }

  return {
    status,
    minRequiredProducts,
    minRequiredNotices,
    productCount,
    publishedNoticeCount,
    missingBatchCount,
    missingWarrantyCount,
    inputDataSummary: `${productCount} product(s), ${publishedNoticeCount} published/verified notice(s), ${missingBatchCount} missing batch/lot, ${missingWarrantyCount} missing warranty date.`,
    methodSummary:
      'Weighted heuristic combining confirmed matches (+22), potential matches (+11), missing batch trace (+6), active notices (+3), and monthly warranty expirations (+5.5/item).',
    horizonSummary:
      '6-month rolling monthly horizon with widening +/-5 to +/-15 point heuristic confidence band.',
    assumptions: [
      'Unresolved recall matches continue carrying baseline exposure until remediated or closed.',
      'Products approaching warranty expiration represent higher out-of-pocket replacement exposure.',
    ],
    limitations,
  };
}
