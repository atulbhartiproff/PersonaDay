import { DatePicker, Host, VStack } from '@expo/ui/swift-ui';
import { datePickerStyle, disabled as disabledModifier } from '@expo/ui/swift-ui/modifiers';
import { getDateKey, parseDateKey } from '../../utils/calendar';
import { timeField } from '../../domain/dates';
import type { DateTimeFieldProps } from './DateTimeField';

export function DateTimeField({ day, time, onChange, disabled = false, part }: DateTimeFieldProps) {
  const selected = parseDateKey(day);
  const [hour, minute] = time.split(':').map(Number);
  selected.setHours(hour, minute, 0, 0);
  const modifiers = [datePickerStyle('compact'), disabledModifier(disabled)];
  return <Host colorScheme="dark" matchContents={{ vertical: true }} style={{ width: '100%' }}>
    <VStack spacing={12}>
      {part !== 'time' && <DatePicker title="Date" selection={selected} displayedComponents={['date']} modifiers={modifiers}
        onDateChange={value => onChange(getDateKey(value), time)} />}
      {part !== 'date' && <DatePicker title="Local time" selection={selected} displayedComponents={['hourAndMinute']} modifiers={modifiers}
        onDateChange={value => onChange(day, timeField(value))} />}
    </VStack>
  </Host>;
}
