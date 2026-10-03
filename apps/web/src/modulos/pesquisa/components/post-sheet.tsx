import { Eye, Heart, MessageCircle, Percent } from "lucide-react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { fmtData, fmtNum } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { formatarTaxa } from "@/modulos/pesquisa/lib/redes"
import {
  nomeDoFormato,
  nomeDoTrecho,
  rotuloLegivel,
} from "@/modulos/pesquisa/lib/analise"
import { Cover } from "./cover"
import { ScoreRing } from "@/components/score-ring"
import { ModuloAusente } from "@/components/modulo-ausente"
import { Encaixe } from "@/registro-modulos"
import { motivoDeBloqueio } from "@/modulos/pesquisa/lib/bloqueio"

function Secao({
  titulo,
  children,
}: {
  titulo: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-1.5">
      <p className="eyebrow">{titulo}</p>
      {children}
    </section>
  )
}

export function PostSheet({
  pub,
  perfilId,
  exemplo = false,
  aoFechar,
}: {
  pub: Publicacao | null
  perfilId?: string
  /** Perfil fictício: clonar só funciona com perfil de verdade. */
  exemplo?: boolean
  aoFechar: () => void
}) {
  return (
    <Sheet open={pub !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-md"
      >
        {pub && (
          <>
            <Cover
              pub={pub}
              grande
              className="aspect-[16/11] w-full shrink-0"
            />
            <div className="space-y-6 p-5">
              <SheetHeader className="p-0">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <SheetTitle className="text-xl">
                      {nomeDoFormato(pub.formato)}
                    </SheetTitle>
                    <SheetDescription>
                      {fmtData(pub.publicadoEm)}
                    </SheetDescription>
                  </div>
                  <ScoreRing nota={pub.nota} tamanho={52} />
                </div>
              </SheetHeader>

              {perfilId && (
                <Encaixe
                  nome="pesquisa:clonar"
                  props={{
                    perfilId,
                    publicacaoId: pub.id,
                    motivo: exemplo
                      ? t("pesquisa.bloqueio.perfilExemplo")
                      : motivoDeBloqueio(pub),
                  }}
                  fallback={
                    <ModuloAusente
                      modulo={t("pesquisa.clonar.modulo")}
                      acao={t("pesquisa.clonar.acao")}
                    />
                  }
                />
              )}

              {(pub.curtidas !== null ||
                pub.comentarios !== null ||
                pub.alcance !== null ||
                (pub.taxaEngajamento ?? null) !== null) && (
                <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums">
                  {pub.curtidas !== null && (
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="size-4 text-muted-foreground" />
                      {t("pesquisa.post.curtidas", {
                        count: pub.curtidas,
                        n: fmtNum(pub.curtidas),
                      })}
                    </span>
                  )}
                  {pub.comentarios !== null && (
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="size-4 text-muted-foreground" />
                      {t("pesquisa.post.comentarios", {
                        count: pub.comentarios,
                        n: fmtNum(pub.comentarios),
                      })}
                    </span>
                  )}
                  {(pub.taxaEngajamento ?? null) !== null && (
                    <span
                      className="inline-flex items-center gap-1.5"
                      title={t("pesquisa.post.engajamentoDica")}
                    >
                      <Percent className="size-4 text-muted-foreground" />
                      {t("pesquisa.post.engajamento", {
                        taxa: formatarTaxa(pub.taxaEngajamento ?? null, localeAtual()) ?? "",
                      })}
                    </span>
                  )}
                  {pub.alcance !== null && (
                    <span className="inline-flex items-center gap-1.5">
                      <Eye className="size-4 text-muted-foreground" />
                      {t("pesquisa.post.visualizacoes", {
                        count: pub.alcance,
                        n: fmtNum(pub.alcance),
                      })}
                    </span>
                  )}
                </div>
              )}

              {pub.semLeitor && (
                <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
                  {t("pesquisa.post.semLeitor")}
                </p>
              )}

              {pub.laminas !== undefined && pub.laminas > 1 && (
                <Secao titulo={t("pesquisa.post.laminas", { n: pub.laminas })}>
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                    {Array.from({ length: pub.laminas }, (_, i) => (
                      <img
                        key={i}
                        src={`/api/publicacoes/${pub.id}/lamina/${i + 1}`}
                        alt={t("pesquisa.post.lamina", { n: i + 1 })}
                        loading="lazy"
                        className="h-44 w-auto shrink-0 rounded-md border"
                      />
                    ))}
                  </div>
                </Secao>
              )}

              {pub.pendente && (
                <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
                  {t("pesquisa.post.pendente")}
                </p>
              )}

              {pub.nota === null && !pub.pendente && !pub.semLeitor && (
                <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
                  {t("pesquisa.post.semNota")}
                </p>
              )}

              {pub.resumo && (
                <Secao titulo={t("pesquisa.post.oQueFaz")}>
                  <p className="text-sm leading-relaxed">{pub.resumo}</p>
                </Secao>
              )}

              {pub.descricaoVisual && (
                <Secao titulo={t("pesquisa.post.oQueSeVe")}>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pub.descricaoVisual}
                  </p>
                </Secao>
              )}

              {pub.anatomia.length > 0 && (
                <section className="space-y-3">
                  <p className="eyebrow">{t("pesquisa.post.anatomia")}</p>
                  <ol className="relative space-y-4 border-l pl-4">
                    {pub.anatomia.map((trecho, i) => (
                      <li key={i} className="relative">
                        <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-brand ring-4 ring-background" />
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-sm font-medium">
                            {nomeDoTrecho(trecho.tipo)}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {trecho.t}
                          </p>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {trecho.texto}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {pub.rotulos.length > 0 && (
                <Secao titulo={t("pesquisa.post.classificacao")}>
                  <div className="flex flex-wrap gap-1.5">
                    {pub.rotulos.map((r) => (
                      <span
                        key={r}
                        className="rounded-full border px-2.5 py-1 text-xs"
                      >
                        {rotuloLegivel(r)}
                      </span>
                    ))}
                  </div>
                </Secao>
              )}

              {pub.textoNaTela && (
                <Secao titulo={t("pesquisa.post.textoNaTela")}>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pub.textoNaTela}
                  </p>
                </Secao>
              )}

              {pub.fala && (
                <Secao titulo={t("pesquisa.post.fala")}>
                  <p className="max-h-60 overflow-y-auto text-sm leading-relaxed text-muted-foreground">
                    {pub.fala}
                  </p>
                </Secao>
              )}

              {pub.legenda && (
                <Secao titulo={t("pesquisa.post.legenda")}>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pub.legenda}
                  </p>
                </Secao>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
