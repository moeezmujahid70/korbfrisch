import { FIELD } from "./ui";

type Props = {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  maxLength?: number;
  inputMode?: "decimal" | "numeric";
  type?: string;
  long?: boolean;
};

export function TextField({ name, label, value, onChange, error, long, ...more }: Props) {
  const Tag = (long ? "textarea" : "input") as "input";
  return (
    <div>
      <label htmlFor={name} className="mb-1 block font-bold">
        {label}
      </label>
      <Tag
        id={name}
        name={name}
        value={value}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={FIELD}
        {...more}
      />
      {error && (
        <p id={`${name}-error`} className="mt-1 font-semibold text-aubergine">
          {error}
        </p>
      )}
    </div>
  );
}
