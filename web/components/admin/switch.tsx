type Props = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Says what the switch belongs to when several have the same label. */
  describedBy?: string;
};

export function Switch({ label, checked, onChange, disabled, describedBy }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="group flex min-h-12 w-full items-center justify-between gap-3 text-left font-semibold disabled:opacity-55"
    >
      {label}
      <span className="flex h-8 w-14 shrink-0 items-center rounded-full border border-field bg-white p-0.5 group-aria-checked:border-aubergine group-aria-checked:bg-aubergine">
        <span className="size-6 rounded-full bg-field transition-transform group-aria-checked:translate-x-6 group-aria-checked:bg-[white] motion-reduce:transition-none" />
      </span>
    </button>
  );
}
