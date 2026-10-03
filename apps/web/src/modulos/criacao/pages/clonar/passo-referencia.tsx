import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useSearchParams } from "react-router"
import { ArrowRight, Info, Video } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { ScoreRing } from "@/components/score-ring"
import { Button } from "@/components/ui/button"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { Trans } from "@/components/trans"
import { rotuloLegivel } from "@/modulos/pesquisa/lib/analise"
import { motivoDeBloqueio } from "@/modulos/pesquisa/lib/bloqueio"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"

/** Chave do estado de um clone anterior, em minúsculas (vai no meio de uma linha). */
const CHAVE_STATUS: Record<string, string> = {
  rascunho: "criacao.estadoMin.rascunho",
  gerando: "criacao.estadoMin.gerando",
  pronto: "criacao.estadoMin.pronto",
  erro: "criacao.estadoMin.erro",
}

/** O estado em minúsculas. Um estado que o app não conhece aparece como veio. */
function nomeDoStatus(status: string): string {
  const chave = CHAVE_STATUS[status]
  return chave ? t(chave) : status
}

export function urlDaLamina(pub: Publicacao, i: number) {
  return (pub.laminas ?? 0) > 1
    ? `/api/publicacoes/${pub.id}/lamina/${i + 1}`
    : pub.capa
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
    queryFn: () => apiCriacao.clonesDaPublicacao(pub.id),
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
              alt={t("criacao.comum.lamina", { n: atual + 1 })}
              className="aspect-[4/5] w-full object-cover"
            />
          ) : (
            <div className="grid aspect-[4/5] place-items-center text-sm text-muted-foreground">
              {t("criacao.referencia.semImagem")}
            </div>
          )}
        </div>
        {total > 1 && (
          <div
            className="flex gap-2 overflow-x-auto pb-2"
            role="group"
            aria-label={t("criacao.referencia.laminasDaReferencia")}
          >
            {Array.from({ length: total }, (_, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={i === atual}
                aria-label={t("criacao.comum.lamina", { n: i + 1 })}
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
          {total > 1
            ? t("criacao.referencia.laminaDeTotal", { n: atual + 1, total })
            : t("criacao.referencia.imagemUnica")}
        </p>
      </div>

      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="eyebrow">{t("criacao.referencia.escolhida")}</p>
            <h2 className="mt-1 text-lg font-medium">
              {pub.formato === "carrossel"
                ? t("criacao.comum.carrossel")
                : t("criacao.comum.imagem")}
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
            <span className="eyebrow mr-2">{t("criacao.referencia.gancho")}</span>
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
          <Trans
            chave="criacao.referencia.aviso"
            componentes={{ b: <b className="font-medium text-foreground" /> }}
          />
        </Aviso>

        {bloqueio ? (
          <Aviso icone={<Video className="size-4" />} tom="atencao">
            {bloqueio}
          </Aviso>
        ) : (
          <Button onClick={aoUsar} className="gap-2">
            {t("criacao.referencia.usar")}
            <ArrowRight className="size-4" />
          </Button>
        )}

        {anteriores.data && anteriores.data.length > 0 && (
          <div className="space-y-2 border-t pt-4">
            <p className="eyebrow">{t("criacao.referencia.anteriores")}</p>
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
                    · {nomeDoStatus(c.status)} ·{" "}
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
