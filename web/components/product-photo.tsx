/** Placeholder until photos can be uploaded (plan 2). */
export function ProductPhoto({ name, className = "" }: { name: string; className?: string }) {
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center overflow-hidden rounded-[14px] bg-sand p-1 text-center leading-tight break-words hyphens-auto text-muted ${className}`}
    >
      {name}
    </div>
  );
}
