export const formatMoney = (
  amount,
  currency = 'KES',
  options = {}
) => {
  const {
    compact = false,
    signed = false,
  } = options;

  const raw = Number(amount);
  const safe = Number.isFinite(raw) ? raw : 0;
  const absVal = Math.abs(safe);

  if (compact && absVal >= 1_000_000) {
    const millions = (absVal / 1_000_000).toFixed(1).replace(/\.0$/, '');
    const prefix = signed ? (safe > 0 ? '+' : safe < 0 ? '-' : '') : safe < 0 ? '-' : '';
    return `${prefix}${currency} ${millions}M`;
  }

  if (compact && absVal >= 10_000) {
    const thousands = (absVal / 1_000).toFixed(1).replace(/\.0$/, '');
    const prefix = signed ? (safe > 0 ? '+' : safe < 0 ? '-' : '') : safe < 0 ? '-' : '';
    return `${prefix}${currency} ${thousands}K`;
  }

  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const prefix = signed
    ? safe > 0
      ? '+'
      : safe < 0
        ? '-'
        : ''
    : safe < 0
      ? '-'
      : '';

  return `${prefix}${currency} ${formatted}`;
};

export const formatDisplayGreetingName = (rawName) => {
  const cleaned = String(rawName || '').trim();
  if (!cleaned || cleaned === 'undefined' || cleaned === 'null') return 'User';
  return cleaned
    .split(/\s+/)
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
};

export const getUserInitials = (displayName) => {
  const parts = String(displayName || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};