import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, FileCheck, Info } from 'lucide-react';
import type { MatchStatus, NoticeStatus, VerificationStatus } from '../types/tracenest';

export function MatchStatusSignal({
  status,
}: {
  status: MatchStatus | 'warranty_expiring';
  pulseHighRisk?: boolean;
}) {
  if (status === 'warranty_expiring') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Warranty Expiring ≤30d
      </span>
    );
  }
  if (status === 'confirmed_match') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap shrink-0">
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Confirmed Identifier Match
      </span>
    );
  }
  if (status === 'potential_match') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Potential Match
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      No Matching Notice Found
    </span>
  );
}

export function NoticeVerificationSignal({
  status,
  verificationStatus,
  isSeedData,
}: {
  status: NoticeStatus;
  verificationStatus: VerificationStatus;
  isSeedData?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {verificationStatus === 'verified' ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
          <FileCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Verified Notice
        </span>
      ) : verificationStatus === 'rejected' ? (
        <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-400 whitespace-nowrap shrink-0">
          <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Rejected
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Pending Verification
        </span>
      )}

      <span aria-hidden="true" className="text-[var(--tn-text-muted)]">
        ·
      </span>
      <span className="text-[var(--tn-text-secondary)] capitalize">{status.replace('_', ' ')}</span>

      {isSeedData && (
        <>
          <span aria-hidden="true" className="text-[var(--tn-text-muted)]">
            ·
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--tn-text-muted)] font-medium whitespace-nowrap shrink-0">
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Sample Seed Notice
          </span>
        </>
      )}
    </div>
  );
}
