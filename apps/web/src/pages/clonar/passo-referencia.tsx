import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useSearchParams } from "react-router"
import { ArrowRight, Info, Video } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { ScoreRing } from "@/components/score-ring"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"
import { fmtData, rotuloLegivel } from "@/lib/analise"
import type { Publicacao } from "@/lib/types"

const NOME_STATUS: Record<string, string> = {
  rascunho: "rascunho",
  gerando: "gerando",
  pronto: "pronto",
  erro: "com erro",
}

export function urlDaLamina(pub: Publicacao, i: number) {
  return (pub.laminas ?? 0) > 1
    ? `/api/publicacoes/${pub.id}/lamina/${i + 1}`
    : pub.capa
}

/** Por que esta publicação ainda não pode ser clonada. Nulo quando pode. */
export function motivoDeBloqueio(pub: Publicacao): string | null {
  if (pub.formato === "video") return "Clone de vídeo ainda não existe."
  if (pub.pendente) return "Esta publicação ainda está na fila de leitura."
  if (pub.semLeitor)
    return "Esta publicação foi coletada antes da leitura de imagem. Peça a análise de novo."
  if (!pub.capa && !(pub.laminas && pub.laminas > 0))
    return "A imagem desta publicação não está guardada. Peça a análise de novo."
  return null
}

export function PassoReferencia({
  pub,
  perfilId,
  aoUsar,
}: {
  pub: Publicacao
  perfilId: string
  aoUsar: () => void
}) {
  const [atual, setAtual] = useState(0)
  // Quem veio de outra página (por exemplo, Criativos) mantém o Voltar ao abrir um clone anterior.
  const de = useSearchParams()[0].get("de")
  const sufixoDe = de ? `&de=${encodeURIComponent(de)}` : ""
  const anteriores = useQuery({
    queryKey: ["clones", pub.id],
    queryFn: () => api.clonesDaPublicacao(pub.id),
  })
  const bloqueio = motivoDeBloqueio(pub)
  const total = Math.max(pub.laminas ?? 0, 1)
  const imagem = (i: number) => urlDaLamina(pub, i)

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-xl border bg-card">
          {imagem(atual) ? (
            <img
              src={imagem(atual)}
              alt={`Lâmina ${atual + 1}`}
              className="aspect-[4/5] w-full object-cover"
            />
          ) : (
            <div className="grid aspect-[4/5] place-items-center text-sm text-muted-foreground">
              Sem imagem guardada
            </div>
          )}
        </div>
        {total > 1 && (
          <div
            className="flex gap-2 overflow-x-auto pb-2"
            role="group"
            aria-label="Lâminas da referência"
          >
            {Array.from({ length: total }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === atual}
                aria-label={`Lâmina ${i + 1}`}
                onClick={() => setAtual(i)}
                className="shrink-0 overflow-hidden rounded-md border-2 border-transparent aria-pressed:border-brand"
              >
                <img
                  src={imagem(i)}
                  alt=""
                  loading="lazy"
                  className="h-24 w-auto"
                />
              </button>
            ))}
          </div>
        )}
        <p className="font-mono text-[11px] text-muted-foreground">
          {total > 1 ? `Lâmina ${atual + 1} de ${total}` : "Imagem única"}
        </p>
      </div>

      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Referência escolhida</p>
            <h2 className="mt-1 text-lg font-medium">
              {pub.formato === "carrossel" ? "Carrossel" : "Imagem"}
            </h2>
            <p className="font-mono text-[11px] text-muted-foreground">
              {fmtData(pub.publicadoEm)}
            </p>
          </div>
          <ScoreRing nota={pub.nota} tamanho={48} />
        </div>

        {pub.resumo && <p className="text-sm leading-relaxed">{pub.resumo}</p>}
        {pub.gancho && (
          <p className="text-sm text-muted-foreground">
            <span className="eyebrow mr-2">Gancho</span>
            {pub.gancho}
          </p>
        )}
        {pub.rotulos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {pub.rotulos.map((r) => (
              <span
                key={r}
                className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground"
              >
                {rotuloLegivel(r)}
              </span>
            ))}
          </div>
        )}

        <Aviso icone={<Info className="size-4" />}>
          Você cria uma peça{" "}
          <b className="font-medium text-foreground">
            nova, inspirada na ideia
          </b>{" "}
          deste post. A imagem original não vai para o gerador: ele cria cena,
          personagens e composição próprios, com o texto novo e a sua marca.
        </Aviso>

        {bloqueio ? (
          <Aviso icone={<Video className="size-4" />} tom="atencao">
            {bloqueio}
          </Aviso>
        ) : (
          <Button onClick={aoUsar} className="gap-2">
            Usar esta referência
            <ArrowRight className="size-4" />
          </Button>
        )}

        {anteriores.data && anteriores.data.length > 0 && (
          <div className="space-y-2 border-t pt-4">
            <p className="eyebrow">Clones anteriores desta referência</p>
            <ul className="space-y-1.5 text-sm">
              {anteriores.data.map((c) => (
                <li key={c.id}>
                  <Link
                    to={`/clonar/${perfilId}/${pub.id}?clone=${c.id}&passo=${c.status === "rascunho" ? "textos" : "resultado"}${sufixoDe}`}
                    className="text-brand-soft underline-offset-4 hover:underline"
                  >
                    {c.marca}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    · {NOME_STATUS[c.status] ?? c.status} ·{" "}
                    {fmtData(c.criadoEm)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
