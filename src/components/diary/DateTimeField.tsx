import { Field } from './kit';

export type DateTimeFieldProps = {
  day: string;
  time: string;
  onChange: (day: string, time: string) => void;
  disabled?: boolean;
  part?: 'date' | 'time';
};

export function DateTimeField({ day, time, onChange, disabled, part }: DateTimeFieldProps) {
  return <>
    {part !== 'time' && <Field label="Date (YYYY-MM-DD)" value={day} editable={!disabled} onChangeText={value => onChange(value, time)} autoCapitalize="none" />}
    {part !== 'date' && <Field label="Local time (HH:MM)" value={time} editable={!disabled} onChangeText={value => onChange(day, value)} autoCapitalize="none" />}
  </>;
}
