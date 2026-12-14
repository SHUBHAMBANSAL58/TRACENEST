import type { MatchStatus, Product } from '../types/tracenest';

export const VAULT_CSV_HEADERS = [
  'ID',
  'Name',
  'Brand',
  'Manufacturer',
  'Category',
  'Collection',
  'Room / Location',
  'Model Number',
  'Batch Number',
  'Lot Number',
  'Serial Number',
  'Barcode / GTIN',
  'Purchase Date',
  'Purchase Price',
  'Currency',
  'Seller',
  'Warranty Provider',
  'Warranty Start Date',
  'Warranty Expiry Date',
  'Recall Safety Status',
  'Alert Subscription',
  'Last Checked At',
  'Updated At',
] as const;

const FORMULA_TRIGGER_RE = /^[\s\t\r]*[=+\-@]|^[\t\r]/;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);

  // Neutralize spreadsheet formula injection (CSV/DDE injection)
  if (FORMULA_TRIGGER_RE.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatMatchStatusCsvLabel(status: MatchStatus): string {
  if (status === 'confirmed_match') return 'Confirmed Identifier Match';
  if (status === 'potential_match') return 'Potential Match';
  return 'No Matching Notice Found';
}

export function productToCsvRow(product: Product): string[] {
  return [
    product.id,
    product.name,
    product.brand,
    product.manufacturer ?? '',
    product.category,
    product.collectionName ?? '',
    product.roomLocation ?? '',
    product.modelNumber ?? '',
    product.batchNumber ?? '',
    product.lotNumber ?? '',
    product.serialNumber ?? '',
    product.barcode ?? '',
    product.purchaseDate ?? '',
    product.purchasePrice ?? '',
    product.currency ?? '',
    product.seller ?? '',
    product.warrantyProvider ?? '',
    product.warrantyStartDate ?? '',
    product.warrantyExpiryDate ?? '',
    formatMatchStatusCsvLabel(product.highestMatchStatus),
    product.alertSubscription ? 'Enabled' : 'Disabled',
    product.lastCheckedAt ?? '',
    product.updatedAt,
  ];
}

export function buildVaultCsvContent(
  products: Product[],
  options: { includeBom?: boolean } = {},
): string {
  const headerLine = VAULT_CSV_HEADERS.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = products.map((product) =>
    productToCsvRow(product)
      .map((cell) => sanitizeCsvCell(cell))
      .join(','),
  );
  const csv = [headerLine, ...dataLines].join('\r\n');
  return options.includeBom ? `\uFEFF${csv}` : csv;
}

export function formatVaultCsvFilename(date: Date = new Date()): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `tracenest-vault-${yyyy}-${mm}-${dd}.csv`;
}

export function triggerVaultCsvDownload(
  products: Product[],
  dateOrFilename: Date | string = new Date(),
): { filename: string; rowCount: number; csv: string } {
  const filename =
    typeof dateOrFilename === 'string'
      ? dateOrFilename
      : formatVaultCsvFilename(dateOrFilename);
  const csv = buildVaultCsvContent(products, { includeBom: true });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    filename,
    rowCount: products.length,
    csv,
  };
}
