type Props = {
  name: string;
  imageKey: string | null;
  size?: "small" | "large";
  className?: string;
};

/** The product's photo, or its name while there is none. */
export function ProductPhoto({ name, imageKey, size = "small", className = "" }: Props) {
  if (imageKey) {
    return (
      // The API already serves small WebP files, so Next.js does not need to resize them again.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/api/images/${imageKey}-${size}.webp`}
        alt={name}
        loading={size === "small" ? "lazy" : undefined}
        className={`rounded-[14px] bg-sand object-cover ${className}`}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={`flex items-center justify-center overflow-hidden rounded-[14px] bg-sand p-1 text-center leading-tight break-words hyphens-auto text-muted ${className}`}
    >
      {name}
    </div>
  );
}
