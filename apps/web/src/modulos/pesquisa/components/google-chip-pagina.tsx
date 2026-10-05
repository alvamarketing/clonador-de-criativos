/** A página citada, como botão: abre a folha da página. Mostra o número que o Google deu (#4) e o domínio. */
export function ChipDePagina({ posicao, dominio, aoAbrir }: { posicao: number; dominio: string; aoAbrir: (posicao: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => aoAbrir(posicao)}
      title={dominio}
      className="rounded-full border bg-accent/40 px-2 py-0.5 text-xs tabular-nums transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      #{posicao} {dominio}
    </button>
  )
}
