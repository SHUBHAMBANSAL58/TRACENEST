import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bot, Check, FileText, Upload } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GeometricLoader } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import { fetchProducts, saveProductRecord } from '../lib/dataService';
import { isValidImageUrl } from '../lib/security';
import {
  PRODUCT_CATEGORIES,
  PRODUCT_COLLECTIONS,
  type ExtractedInvoiceData,
  type ExtractedProductData,
} from '../types/tracenest';

const productFormSchema = z.object({
  name: z.string().trim().min(1, 'Product name is required.').max(160),
  brand: z.string().trim().min(1, 'Brand is required.').max(120),
  manufacturer: z.string().trim().max(120),
  category: z.enum(PRODUCT_CATEGORIES),
  collectionName: z.string().trim().max(80),
  roomLocation: z.string().trim().max(80),
  barcode: z.string().trim().max(80),
  modelNumber: z.string().trim().max(100),
  serialNumber: z.string().trim().max(100),
  batchNumber: z.string().trim().max(100),
  lotNumber: z.string().trim().max(100),
  purchaseDate: z.string().trim().max(32),
  purchasePrice: z.string().trim().max(32),
  estimatedReplacementValue: z.string().trim().max(32),
  insuredValue: z.string().trim().max(32),
  currency: z.string().trim().max(12),
  seller: z.string().trim().max(120),
  warrantyProvider: z.string().trim().max(120),
  warrantyStartDate: z.string().trim().max(32),
  warrantyExpiryDate: z.string().trim().max(32),
  expiryDate: z.string().trim().max(32),
  maintenanceIntervalDays: z.string().trim().max(12),
  nextMaintenanceDate: z.string().trim().max(32),
  notes: z.string().trim().max(1000),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(isValidImageUrl, 'Image URL must be a valid public http(s) URL or local asset path.'),
  alertSubscription: z.boolean(),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

export function ProductFormPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEditing = Boolean(id);
  const { user, apiFetch } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // AI Smart Product & Invoice Extraction state (requires explicit user confirmation)
  const [extractMode, setExtractMode] = useState<'label' | 'invoice'>('label');
  const [extractText, setExtractText] = useState('');
  const [extractFile, setExtractFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractedPreview, setExtractedPreview] = useState<ExtractedProductData | null>(null);
  const [invoicePreview, setInvoicePreview] = useState<ExtractedInvoiceData | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user) && isEditing,
  });

  const existingProduct = productsQuery.data?.find((p) => p.id === id);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: '',
      brand: '',
      manufacturer: '',
      category: 'Electronics',
      collectionName: 'Home',
      roomLocation: '',
      barcode: searchParams.get('barcode') || '',
      modelNumber: searchParams.get('model') || '',
      serialNumber: searchParams.get('serial') || '',
      batchNumber: searchParams.get('batch') || '',
      lotNumber: '',
      purchaseDate: '',
      purchasePrice: '',
      estimatedReplacementValue: '',
      insuredValue: '',
      currency: 'INR',
      seller: '',
      warrantyProvider: '',
      warrantyStartDate: '',
      warrantyExpiryDate: '',
      expiryDate: '',
      maintenanceIntervalDays: '',
      nextMaintenanceDate: '',
      notes: '',
      imageUrl: '',
      alertSubscription: true,
    },
  });

  useEffect(() => {
    if (existingProduct) {
      reset({
        name: existingProduct.name,
        brand: existingProduct.brand,
        manufacturer: existingProduct.manufacturer || '',
        category: existingProduct.category,
        collectionName: existingProduct.collectionName || 'Home',
        roomLocation: existingProduct.roomLocation || '',
        barcode: existingProduct.barcode || '',
        modelNumber: existingProduct.modelNumber || '',
        serialNumber: existingProduct.serialNumber || '',
        batchNumber: existingProduct.batchNumber || '',
        lotNumber: existingProduct.lotNumber || '',
        purchaseDate: existingProduct.purchaseDate || '',
        purchasePrice: existingProduct.purchasePrice || '',
        estimatedReplacementValue: existingProduct.estimatedReplacementValue || '',
        insuredValue: existingProduct.insuredValue || '',
        currency: existingProduct.currency || 'INR',
        seller: existingProduct.seller || '',
        warrantyProvider: existingProduct.warrantyProvider || '',
        warrantyStartDate: existingProduct.warrantyStartDate || '',
        warrantyExpiryDate: existingProduct.warrantyExpiryDate || '',
        expiryDate: existingProduct.expiryDate || '',
        maintenanceIntervalDays: existingProduct.maintenanceIntervalDays
          ? String(existingProduct.maintenanceIntervalDays)
          : '',
        nextMaintenanceDate: existingProduct.nextMaintenanceDate || '',
        notes: existingProduct.notes || '',
        imageUrl: existingProduct.imageUrl || '',
        alertSubscription: existingProduct.alertSubscription,
      });
    }
  }, [existingProduct, reset]);

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed =
      extractMode === 'invoice'
        ? ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
        : ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setExtractError(
        extractMode === 'invoice'
          ? 'Supported invoice formats are JPEG, PNG, WebP, or PDF.'
          : 'Supported label image formats are JPEG, PNG, and WebP.',
      );
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setExtractError('File must be under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      setExtractFile({ base64, mimeType: file.type, name: file.name });
      setExtractError(null);
    };
    reader.readAsDataURL(file);
  };

  const runExtraction = async () => {
    setExtractError(null);
    setExtracting(true);
    try {
      if (extractMode === 'label') {
        const res = await apiFetch<{ extracted: ExtractedProductData }>('/api/ai/extract-product', {
          method: 'POST',
          body: JSON.stringify({
            text: extractText || undefined,
            imageBase64: extractFile?.base64,
            mimeType: extractFile?.mimeType,
          }),
        });
        setExtractedPreview(res.extracted);
        setInvoicePreview(null);
      } else {
        const res = await apiFetch<{ extracted: ExtractedInvoiceData }>('/api/ai/extract-invoice', {
          method: 'POST',
          body: JSON.stringify({
            text: extractText || undefined,
            imageBase64: extractFile?.base64,
            mimeType: extractFile?.mimeType,
          }),
        });
        setInvoicePreview(res.extracted);
        setExtractedPreview(null);
      }
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Unable to extract details.');
    } finally {
      setExtracting(false);
    }
  };

  const applyExtractedFields = () => {
    if (!extractedPreview) return;
    if (extractedPreview.productName) setValue('name', extractedPreview.productName, { shouldValidate: true });
    if (extractedPreview.brand) setValue('brand', extractedPreview.brand, { shouldValidate: true });
    if (extractedPreview.manufacturer) setValue('manufacturer', extractedPreview.manufacturer);
    if (extractedPreview.modelNumber) setValue('modelNumber', extractedPreview.modelNumber);
    if (extractedPreview.serialNumber) setValue('serialNumber', extractedPreview.serialNumber);
    if (extractedPreview.batchNumber) setValue('batchNumber', extractedPreview.batchNumber);
    if (extractedPreview.barcode) setValue('barcode', extractedPreview.barcode);
    if (extractedPreview.categorySuggestion) setValue('category', extractedPreview.categorySuggestion);
    setExtractedPreview(null);
  };

  const applyInvoiceFields = () => {
    if (!invoicePreview) return;
    if (invoicePreview.productName) setValue('name', invoicePreview.productName, { shouldValidate: true });
    if (invoicePreview.brand) setValue('brand', invoicePreview.brand, { shouldValidate: true });
    if (invoicePreview.modelNumber) setValue('modelNumber', invoicePreview.modelNumber);
    if (invoicePreview.seller) setValue('seller', invoicePreview.seller);
    if (invoicePreview.invoiceDate && /^\d{4}-\d{2}-\d{2}/.test(invoicePreview.invoiceDate)) {
      setValue('purchaseDate', invoicePreview.invoiceDate.slice(0, 10));
      setValue('warrantyStartDate', invoicePreview.invoiceDate.slice(0, 10));
    }
    if (invoicePreview.price) setValue('purchasePrice', invoicePreview.price);
    if (invoicePreview.currency) setValue('currency', invoicePreview.currency);
    if (invoicePreview.warrantyReference) setValue('warrantyProvider', invoicePreview.warrantyReference);
    if (invoicePreview.invoiceNumber) {
      setValue('notes', `Invoice #${invoicePreview.invoiceNumber}`);
    }
    setInvoicePreview(null);
  };

  const onSubmit = async (values: ProductFormValues) => {
    if (!user) return;
    setSubmitError(null);
    setSaving(true);
    try {
      const parsedInterval = Number.parseInt(values.maintenanceIntervalDays, 10);
      const saved = await saveProductRecord(
        user,
        {
          ...values,
          maintenanceIntervalDays:
            Number.isFinite(parsedInterval) && parsedInterval > 0 ? parsedInterval : undefined,
        },
        id,
        apiFetch,
      );
      await queryClient.invalidateQueries({ queryKey: ['products', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['notifications', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user.uid] });
      await queryClient.invalidateQueries({ queryKey: ['compliance-audit', user.uid] });
      navigate(`/vault/${saved.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title={isEditing ? 'Edit Registered Product' : 'Register New Product'}
      breadcrumb={`TRACENEST / My Vault / ${isEditing ? 'Edit' : 'New'}`}
      primaryAction={
        <Link
          to="/vault"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Vault
        </Link>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Main Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="lg:col-span-8 tn-panel rounded-xl p-6 space-y-6"
        >
          {submitError && (
            <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {submitError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Product Name *
              </label>
              <input
                id="prod-name"
                type="text"
                {...register('name')}
                placeholder="e.g., Precision Pour Electric Kettle 1.0L"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
              {errors.name && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="prod-brand" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Brand *
              </label>
              <input
                id="prod-brand"
                type="text"
                {...register('brand')}
                placeholder="e.g., AromaCraft"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
              {errors.brand && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.brand.message}</p>}
            </div>

            <div>
              <label htmlFor="prod-category" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Category *
              </label>
              <select
                id="prod-category"
                {...register('category')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-collection" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Collection / Space
              </label>
              <select
                id="prod-collection"
                {...register('collectionName')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              >
                {PRODUCT_COLLECTIONS.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prod-room" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Room / Physical Location
              </label>
              <input
                id="prod-room"
                type="text"
                {...register('roomLocation')}
                placeholder="e.g., Kitchen Counter, Study Desk"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-mfg" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Manufacturer
              </label>
              <input
                id="prod-mfg"
                type="text"
                {...register('manufacturer')}
                placeholder="Optional manufacturer legal name"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-barcode" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Barcode / GTIN / EAN
              </label>
              <input
                id="prod-barcode"
                type="text"
                {...register('barcode')}
                placeholder="e.g., 8901425009123"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-model" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Model Number
              </label>
              <input
                id="prod-model"
                type="text"
                {...register('modelNumber')}
                placeholder="e.g., AC-EK100"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-serial" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Serial Number (kept private)
              </label>
              <input
                id="prod-serial"
                type="text"
                {...register('serialNumber')}
                placeholder="e.g., AC1420"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-batch" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Batch Number
              </label>
              <input
                id="prod-batch"
                type="text"
                {...register('batchNumber')}
                placeholder="e.g., BATCH-2025-K09"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-lot" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Lot Number
              </label>
              <input
                id="prod-lot"
                type="text"
                {...register('lotNumber')}
                placeholder="e.g., LOT-2025-88A"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-seller" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Retailer / Seller
              </label>
              <input
                id="prod-seller"
                type="text"
                {...register('seller')}
                placeholder="e.g., Croma Retail, Amazon India"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-purchase" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Purchase Date
              </label>
              <input
                id="prod-purchase"
                type="date"
                {...register('purchaseDate')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label htmlFor="prod-price" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                  Purchase Value
                </label>
                <input
                  id="prod-price"
                  type="text"
                  {...register('purchasePrice')}
                  placeholder="e.g., 3499"
                  className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="prod-currency" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                  Currency
                </label>
                <input
                  id="prod-currency"
                  type="text"
                  {...register('currency')}
                  placeholder="INR"
                  className="w-full px-3 py-2 text-sm font-mono tn-input rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prod-warranty-provider" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Warranty Provider
              </label>
              <input
                id="prod-warranty-provider"
                type="text"
                {...register('warrantyProvider')}
                placeholder="e.g., Manufacturer 2-Year Warranty"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-warranty-start" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Warranty Start Date
              </label>
              <input
                id="prod-warranty-start"
                type="date"
                {...register('warrantyStartDate')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-warranty-expiry" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Warranty Expiry Date
              </label>
              <input
                id="prod-warranty-expiry"
                type="date"
                {...register('warrantyExpiryDate')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-expiry-date" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Consumable / Product Expiry Date (optional)
              </label>
              <input
                id="prod-expiry-date"
                type="date"
                {...register('expiryDate')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-replacement-value" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Estimated Replacement Value
              </label>
              <input
                id="prod-replacement-value"
                type="text"
                {...register('estimatedReplacementValue')}
                placeholder="e.g., 4200"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-insured-value" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Insured Coverage Value
              </label>
              <input
                id="prod-insured-value"
                type="text"
                {...register('insuredValue')}
                placeholder="e.g., 4000"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-maint-interval" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Maintenance Interval (Days)
              </label>
              <input
                id="prod-maint-interval"
                type="number"
                min={1}
                max={3650}
                {...register('maintenanceIntervalDays')}
                placeholder="e.g., 180"
                className="w-full px-3.5 py-2 text-sm font-mono tn-input rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="prod-next-maint" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Next Scheduled Service Date
              </label>
              <input
                id="prod-next-maint"
                type="date"
                {...register('nextMaintenanceDate')}
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prod-image-url" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Product Photo URL (optional)
              </label>
              <input
                id="prod-image-url"
                type="text"
                {...register('imageUrl')}
                placeholder="/src/assets/images/vault_appliance_kettle_1796459297166.jpg"
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="prod-notes" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                Private Ownership Notes
              </label>
              <textarea
                id="prod-notes"
                rows={3}
                {...register('notes')}
                placeholder="Store invoice reference, serial sticker notes, or service instructions..."
                className="w-full px-3.5 py-2 text-sm tn-input rounded-lg"
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-2.5 pt-1">
              <input
                id="prod-alerts"
                type="checkbox"
                {...register('alertSubscription')}
                className="h-4 w-4 rounded border-slate-500 text-blue-600"
              />
              <label htmlFor="prod-alerts" className="text-sm text-[var(--tn-text-secondary)]">
                Subscribe this product to verified recall alert notifications
              </label>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--tn-border)] flex items-center justify-end gap-3">
            <Link
              to="/vault"
              className="px-4 py-2 text-sm font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving & Evaluating...' : isEditing ? 'Save Changes' : 'Save & Evaluate Safety'}
            </button>
          </div>
        </form>

        {/* Smart AI Product & Invoice Extraction Panel */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--tn-text-primary)]">
                {extractMode === 'label' ? (
                  <Bot className="w-4 h-4 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
                ) : (
                  <FileText className="w-4 h-4 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
                )}
                <h2 className="font-display text-base font-semibold">AI Field Extractor</h2>
              </div>
              <div className="inline-flex p-0.5 tn-panel-elevated rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setExtractMode('label');
                    setExtractError(null);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    extractMode === 'label'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-[var(--tn-text-secondary)]'
                  }`}
                >
                  Label
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExtractMode('invoice');
                    setExtractError(null);
                  }}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap transition-colors ${
                    extractMode === 'invoice'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-[var(--tn-text-secondary)]'
                  }`}
                >
                  Invoice
                </button>
              </div>
            </div>

            <p className="text-xs text-[var(--tn-text-secondary)] leading-relaxed">
              {extractMode === 'label'
                ? 'Paste rating plate text or upload a product label photo. Extracted identifiers always require your confirmation before modifying form fields.'
                : 'Paste receipt/invoice text or upload an invoice photo or PDF. Seller, price, purchase date, and warranty references require your confirmation.'}
            </p>

            <div>
              <label htmlFor="extract-text" className="block text-xs font-medium text-[var(--tn-text-secondary)] mb-1.5">
                {extractMode === 'label' ? 'Rating Plate / Label Text' : 'Invoice / Receipt Text'}
              </label>
              <textarea
                id="extract-text"
                rows={4}
                value={extractText}
                onChange={(e) => setExtractText(e.target.value)}
                placeholder={
                  extractMode === 'label'
                    ? 'Example: VoltaGrid Model VG-10K-SLIM Batch LOT-2025-88A Serial VG884210...'
                    : 'Example: Tax Invoice #INV-4091 Seller: Croma Retail Date: 2026-04-12 Total: INR 4,299...'
                }
                className="w-full px-3 py-2 text-xs tn-input rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="extract-file"
                className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                {extractFile
                  ? `Attached: ${extractFile.name}`
                  : extractMode === 'label'
                    ? 'Attach Label Photo (JPEG/PNG)'
                    : 'Attach Invoice (PDF/JPEG/PNG)'}
              </label>
              <input
                id="extract-file"
                type="file"
                accept={
                  extractMode === 'invoice'
                    ? 'image/jpeg,image/png,image/webp,application/pdf'
                    : 'image/jpeg,image/png,image/webp'
                }
                onChange={handleImageFile}
                className="sr-only"
              />
            </div>

            {extractError && (
              <div role="alert" className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {extractError}
              </div>
            )}

            <button
              type="button"
              disabled={extracting || (!extractText.trim() && !extractFile)}
              onClick={runExtraction}
              className="w-full py-2 px-4 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
            >
              {extracting
                ? 'Extracting...'
                : extractMode === 'label'
                  ? 'Extract Label Identifiers'
                  : 'Extract Invoice Details'}
            </button>

            {extracting && (
              <GeometricLoader variant="ai" label="Parsing structured identifiers for confirmation..." />
            )}

            {extractedPreview && (
              <div className="pt-4 border-t border-[var(--tn-border)] space-y-3">
                <p className="text-xs font-semibold text-[var(--tn-text-primary)]">Review Label Extraction</p>
                <dl className="text-xs space-y-1.5 font-mono tn-panel-elevated rounded-lg p-3 text-[var(--tn-text-primary)]">
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Brand:</span> {extractedPreview.brand || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Name:</span> {extractedPreview.productName || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Model:</span> {extractedPreview.modelNumber || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Batch:</span> {extractedPreview.batchNumber || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Serial:</span> {extractedPreview.serialNumber || '—'}</div>
                </dl>
                <p className="text-xs text-[var(--tn-text-secondary)]">{extractedPreview.confidenceNotes}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={applyExtractedFields}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Apply to Form
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtractedPreview(null)}
                    className="py-2 px-3 text-xs font-medium text-[var(--tn-text-secondary)] tn-panel-elevated rounded-lg"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}

            {invoicePreview && (
              <div className="pt-4 border-t border-[var(--tn-border)] space-y-3">
                <p className="text-xs font-semibold text-[var(--tn-text-primary)]">Review Invoice Extraction</p>
                <dl className="text-xs space-y-1.5 font-mono tn-panel-elevated rounded-lg p-3 text-[var(--tn-text-primary)]">
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Seller:</span> {invoicePreview.seller || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Invoice #:</span> {invoicePreview.invoiceNumber || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Date:</span> {invoicePreview.invoiceDate || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Product:</span> {invoicePreview.productName || '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Total:</span> {invoicePreview.price ? `${invoicePreview.currency} ${invoicePreview.price}` : '—'}</div>
                  <div><span className="text-[var(--tn-text-muted)] font-sans">Warranty:</span> {invoicePreview.warrantyReference || '—'}</div>
                </dl>
                <p className="text-xs text-[var(--tn-text-secondary)]">{invoicePreview.confidenceNotes}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={applyInvoiceFields}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Apply Invoice to Form
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoicePreview(null)}
                    className="py-2 px-3 text-xs font-medium text-[var(--tn-text-secondary)] tn-panel-elevated rounded-lg"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </AppShell>
  );
}
