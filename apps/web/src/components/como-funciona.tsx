import {
  ListChecks,
  PencilLine,
  ScanSearch,
  WandSparkles,
  type LucideIcon,
} from "lucide-react"

const PASSOS: { titulo: string; texto: string; icone: LucideIcon }[] = [
  {
    titulo: "Você pede",
    texto: "Diz o que quer pesquisar e quantos anúncios ou publicações.",
    icone: PencilLine,
  },
  {
    titulo: "Busca e leitura",
    texto: "O app puxa os dados, lê imagem e vídeo e classifica cada peça.",
    icone: ScanSearch,
  },
  {
    titulo: "Você decide",
    texto: "Marca o que quer clonar e vê o custo antes.",
    icone: ListChecks,
  },
  {
    titulo: "Gera só o que você autorizar",
    texto:
      "A imagem só é gerada com o valor na sua frente, dentro do limite do dia.",
    icone: WandSparkles,
  },
]

export function ComoFunciona() {
  return (
    <aside
      className="surface space-y-5 p-5 sm:p-6"
      aria-labelledby="como-funciona"
    >
      <h2 id="como-funciona" className="eyebrow">
        Como funciona
      </h2>
      <ol className="space-y-5">
        {PASSOS.map((p, i) => (
          <li key={p.titulo} className="flex gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft">
              <p.icone className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">
                <span className="text-muted-foreground tabular-nums">
                  {i + 1}.
                </span>{" "}
                {p.titulo}
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {p.texto}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </aside>
  )
}
