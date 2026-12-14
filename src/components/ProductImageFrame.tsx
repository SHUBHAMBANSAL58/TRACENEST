import { useState } from 'react';
import { Package } from 'lucide-react';
import { isValidImageUrl } from '../lib/security';

export function ProductImageFrame({
  src,
  alt,
  category,
  className = 'w-full h-44',
}: {
  src?: string;
  alt: string;
  category?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || !isValidImageUrl(src) || failed) {
    return (
      <div
        className={`${className} bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 px-4 text-center`}
      >
        <Package className="w-6 h-6 text-slate-400 dark:text-cyan-400/70 mb-1.5" aria-hidden="true" />
        <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate max-w-full">
          {category || 'Registered Product'}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`${className} overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/70`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
