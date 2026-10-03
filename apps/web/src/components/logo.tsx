export function Logo({ tamanho = 28 }: { tamanho?: number }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden
    >
      <circle
        cx="16"
        cy="16"
        r="12"
        stroke="var(--brand-soft)"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />
      <circle cx="16" cy="16" r="6" fill="var(--brand)" />
      <circle cx="25.2" cy="8.4" r="2.4" fill="var(--brand-soft)" />
    </svg>
  )
}
