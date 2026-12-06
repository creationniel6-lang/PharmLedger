export function formatCurrency(cents: number | undefined | null): string {
  if (cents === undefined || cents === null || Number.isNaN(cents)) {
    return '—';
  }
  const value = cents / 100;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return value < 0 ? `-₱${formatted}` : `₱${formatted}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function getDaysUntilExpiry(expiryYmd: string): number {
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const parts = expiryYmd.split('-').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return 9999;
  const expUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  return Math.round((expUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

export function getStockStatus(stockQty: number, reorderLevel: number): {
  label: string;
  tone: 'nominal' | 'warning' | 'critical';
} {
  if (stockQty === 0) {
    return { label: 'Out of Stock', tone: 'critical' };
  }
  if (stockQty <= reorderLevel) {
    return { label: 'Reorder Needed', tone: 'warning' };
  }
  return { label: 'In Stock', tone: 'nominal' };
}

export function getExpiryStatus(expiryYmd: string): {
  label: string;
  daysLeft: number;
  tone: 'nominal' | 'warning' | 'critical';
} {
  const daysLeft = getDaysUntilExpiry(expiryYmd);
  if (daysLeft < 0) {
    return { label: `Expired (${Math.abs(daysLeft)}d ago)`, daysLeft, tone: 'critical' };
  }
  if (daysLeft <= 30) {
    return { label: `Expires in ${daysLeft}d`, daysLeft, tone: 'critical' };
  }
  if (daysLeft <= 60) {
    return { label: `Expiring (${daysLeft}d)`, daysLeft, tone: 'warning' };
  }
  return { label: 'Valid', daysLeft, tone: 'nominal' };
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export async function processImageFileToDataUrl(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPEG, or WebP image file.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 8 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable for image optimization.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputType, 0.86);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
