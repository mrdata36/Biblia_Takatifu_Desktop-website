export function formatTzs(amount: number): string {
  return `${new Intl.NumberFormat('en-US').format(amount)} TZS`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('sw-TZ', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function buildWhatsappMessage(params: {
  customerName: string;
  orderCode: string;
  planName: string;
  licenseKey: string;
  maxDevices: number;
}): string {
  const warning =
    params.maxDevices > 1
      ? 'Leseni hii ni kwa ajili ya hadi kompyuta 4 pekee. Ukiisambaza au kuiweka kwenye kompyuta ya 5 itafungwa (expire) kiotomatiki kwenye vifaa vyote.'
      : 'Leseni hii ni kwa ajili ya kompyuta yako pekee (Device 1). Ukiisambaza au kuiweka kwenye kompyuta nyingine itafungwa (expire) kiotomatiki.';

  return [
    `Habari ${params.customerName},`,
    `Malipo yako ya Biblia Takatifu Desktop (Oda: ${params.orderCode}) yamethibitishwa.`,
    ``,
    `Kifurushi: ${params.planName}`,
    `License Key: ${params.licenseKey}`,
    ``,
    `Muhimu: ${warning}`,
    ``,
    `Asante kwa kuchagua Mr. Data Tech.`,
  ].join('\n');
}
