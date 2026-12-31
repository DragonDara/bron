import { useState, type ComponentProps } from 'react';
import { Input } from '@ury/ui';

/** Price field that can be cleared while typing without saving a zero price. */
export function PriceInput({
  value,
  onChange,
  ...props
}: Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type'> & {
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState<string | null>(null);

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={text ?? String(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const next = event.target.value.replace(',', '.');
        if (!/^\d*\.?\d*$/.test(next)) return;
        setText(next);
        if (/\d/.test(next)) onChange(Number(next));
      }}
      onBlur={() => setText(null)}
    />
  );
}
