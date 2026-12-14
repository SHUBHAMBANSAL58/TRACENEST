import crypto from 'node:crypto';
import type { Express, NextFunction, Response } from 'express';
import { z } from 'zod';
import { canTransitionEvidenceState, evaluateEvidenceTrustSummary, isValidSha256Hex } from '../lib/evidenceEngine';
import { isValidHttpUrl } from '../lib/security';
import type { AuthenticatedRequest } from './auth';
import type { TracenestStore } from './store';

const DOC_TYPES = [
  'test_lab_report',
  'conformity_declaration',
  'warranty_receipt',
  'manual_spec',
  'safety_certificate',
  'inspection_photo',
  'other',
] as const;

const STATES = ['uploaded_unverified', 'under_review', 'human_verified', 'rejected'] as const;

export function registerEvidenceRoutes(
  app: Express,
  store: TracenestStore,
  requireAuth: (req: AuthenticatedRequest, res: Response, next: NextFunction) => unknown,
) {
  app.get('/api/evidence', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.actor!;
    const productId = typeof req.query.productId === 'string' ? req.query.productId.trim() : undefined;
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : 'mine';
    const isPrivileged = actor.role === 'reviewer' || actor.role === 'admin';

    const records =
      scope === 'review_queue' && isPrivileged
        ? store.listAllEvidenceRecords(productId)
        : store.listEvidenceRecordsForOwner(actor.uid, productId);

    const ownerProducts = store.listProductsForOwner(actor.uid);
    const summary = evaluateEvidenceTrustSummary(
      records,
      productId ? [productId] : ownerProducts.map((p) => p.id),
    );

    return res.json({ records, summary });
  });

  app.post('/api/evidence', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      productId: z.string().trim().min(1).max(128),
      title: z.string().trim().min(2).max(200),
      docType: z.enum(DOC_TYPES),
      fileName: z.string().trim().max(240).optional(),
      mimeType: z.string().trim().max(120).optional(),
      fileSizeBytes: z.number().int().min(0).max(100_000_000).optional(),
      sha256Digest: z.string().trim().optional(),
      contentForHash: z.string().max(1_000_000).optional(),
      sourceUrl: z.string().trim().max(500).optional(),
      issuerName: z.string().trim().max(160).optional(),
      issuedAt: z.string().trim().max(32).optional(),
      expiresAt: z.string().trim().max(32).optional(),
      notes: z.string().trim().max(2000).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid evidence metadata payload.' });
    }

    const actor = req.actor!;
    const product = store.getProductById(parsed.data.productId);
    if (!product || (product.ownerId !== actor.uid && actor.role !== 'admin')) {
      return res.status(404).json({ error: 'Product not found in authorized workspace.' });
    }

    if (parsed.data.sourceUrl && !isValidHttpUrl(parsed.data.sourceUrl)) {
      return res.status(400).json({ error: 'Source URL must be a valid public http(s) URL.' });
    }

    let sha256Digest = parsed.data.sha256Digest?.trim().toLowerCase() || '';
    if (!isValidSha256Hex(sha256Digest)) {
      const material =
        parsed.data.contentForHash ||
        `${product.id}|${parsed.data.title}|${parsed.data.fileName || ''}|${parsed.data.sourceUrl || ''}|${Date.now()}`;
      sha256Digest = crypto.createHash('sha256').update(material).digest('hex');
    }

    const created = store.createEvidenceRecord({
      ownerId: product.ownerId,
      productId: product.id,
      title: parsed.data.title,
      docType: parsed.data.docType,
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      fileSizeBytes: parsed.data.fileSizeBytes,
      sha256Digest,
      sourceUrl: parsed.data.sourceUrl,
      issuerName: parsed.data.issuerName,
      issuedAt: parsed.data.issuedAt,
      expiresAt: parsed.data.expiresAt,
      notes: parsed.data.notes,
    });

    return res.status(201).json({ record: created });
  });

  app.patch('/api/evidence/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(2).max(200).optional(),
      docType: z.enum(DOC_TYPES).optional(),
      sourceUrl: z.string().trim().max(500).optional(),
      issuerName: z.string().trim().max(160).optional(),
      issuedAt: z.string().trim().max(32).optional(),
      expiresAt: z.string().trim().max(32).optional(),
      notes: z.string().trim().max(2000).optional(),
      verificationState: z.enum(STATES).optional(),
      reviewerNotes: z.string().trim().max(1000).optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid evidence update payload.' });
    }

    const actor = req.actor!;
    const existing = store.getEvidenceRecordById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Evidence record not found.' });
    }

    const isPrivileged = actor.role === 'reviewer' || actor.role === 'admin';
    if (existing.ownerId !== actor.uid && !isPrivileged) {
      return res.status(403).json({ error: 'Not authorized to modify this evidence record.' });
    }

    if (parsed.data.sourceUrl && !isValidHttpUrl(parsed.data.sourceUrl)) {
      return res.status(400).json({ error: 'Source URL must be a valid public http(s) URL.' });
    }

    if (parsed.data.verificationState) {
      const check = canTransitionEvidenceState(
        existing.verificationState,
        parsed.data.verificationState,
        actor.role,
      );
      if (!check.allowed) {
        return res.status(403).json({ error: check.reason });
      }
    }

    const nextState = parsed.data.verificationState;
    const updated = store.updateEvidenceRecord(existing.id, {
      ...parsed.data,
      ...(nextState === 'human_verified' || nextState === 'rejected'
        ? {
            reviewerUid: actor.uid,
            verifiedAt: nextState === 'human_verified' ? new Date().toISOString() : undefined,
          }
        : {}),
    });

    if (updated && nextState) {
      store.appendAuditLog({
        actorUid: actor.uid,
        action: `EVIDENCE_STATE_${nextState.toUpperCase()}`,
        targetType: 'EvidenceRecord',
        targetId: updated.id,
        summary: `Updated evidence "${updated.title}" state to ${nextState}.`,
      });
    }

    return res.json({ record: updated });
  });

  app.delete('/api/evidence/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const actor = req.actor!;
    const existing = store.getEvidenceRecordById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Evidence record not found.' });
    }
    if (existing.ownerId !== actor.uid && actor.role !== 'admin') {
      return res.status(403).json({ error: 'Only the owner or an admin can remove an evidence record.' });
    }
    store.deleteEvidenceRecord(existing.id);
    return res.json({ deleted: true, id: existing.id });
  });
}
