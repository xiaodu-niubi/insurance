import { DatePicker } from 'antd';
import dayjs from 'dayjs';

/** Keep API/form values as ISO dates while offering an accessible calendar. */
export function DateField({ value, onChange, min, max, size, id, disabled }: {
  value?: string;
  onChange?: (value?: string) => void;
  min?: string;
  max?: string;
  size?: 'large' | 'middle' | 'small';
  id?: string;
  disabled?: boolean;
}) {
  return <DatePicker id={id} value={value ? dayjs(value) : null} onChange={date => onChange?.(date?.format('YYYY-MM-DD'))} format="YYYY-MM-DD" placeholder="年-月-日" size={size} disabled={disabled} minDate={min ? dayjs(min) : undefined} maxDate={max ? dayjs(max) : undefined} style={{ width: '100%' }} />;
}
