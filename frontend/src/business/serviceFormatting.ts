export const RELATION_LABELS: Record<string, string> = {
  self: '本人', spouse: '配偶', child: '子女', parent: '父母', other: '其他家人',
};

export function money(value: number | string) {
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function dateText(value: string) {
  return value ? new Date(value).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '—';
}

export function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function ageFromDate(value: string) {
  const today = new Date();
  const birth = new Date(`${value}T00:00:00`);
  return today.getFullYear() - birth.getFullYear() - Number(today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate()));
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : '暂时无法完成操作，请稍后重试';
}

