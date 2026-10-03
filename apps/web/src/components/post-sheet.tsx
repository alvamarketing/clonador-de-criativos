import { Eye, Heart, MessageCircle, Wand2 } from "lucide-react"
import { Link } from "react-router"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import type { Publicacao, TipoTrecho } from "@/lib/types"
import { fmtData, fmtNum, NOME_FORMATO, rotuloLegivel } from "@/lib/analise"
import { Cover } from "./cover"
import { ScoreRing } from "./score-ring"
import { Button } from "@/components/ui/button"
import { motivoDeBloqueio } from "@/pages/clonar/passo-referencia"

const NOME_TRECHO: Record<TipoTrecho, string> = {
  gancho: "Gancho",
  desenvolvimento: "Desenvolvimento",
  prova: "Prova",
  cta: "Chamada para ação",
  contexto: "Contexto",
  problema: "Problema",
  conselho: "Conselho",
  desfecho: "Desfecho",
  oferta: "Oferta",
  chamada: "Chamada para ação",
  outro: "Transição",
}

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
                      {NOME_FORMATO[pub.formato]}
                    </SheetTitle>
                    <SheetDescription>
                      {fmtData(pub.publicadoEm)}
                    </SheetDescription>
                  </div>
                  <ScoreRing nota={pub.nota} tamanho={52} />
                </div>
              </SheetHeader>

              {perfilId && (
                <div className="space-y-1.5">
                  {exemplo || motivoDeBloqueio(pub) ? (
                    <>
                      <Button disabled className="w-full gap-2">
                        <Wand2 className="size-4" />
                        Clonar este criativo
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        {exemplo
                          ? "Perfis de exemplo são fictícios. Analise um perfil de verdade para clonar."
                          : motivoDeBloqueio(pub)}
                      </p>
                    </>
                  ) : (
                    <Button asChild className="w-full gap-2">
                      <Link to={`/clonar/${perfilId}/${pub.id}`}>
                        <Wand2 className="size-4" />
                        Clonar este criativo
                      </Link>
                    </Button>
                  )}
                </div>
              )}

              {(pub.curtidas !== null ||
                pub.comentarios !== null ||
                pub.alcance !== null) && (
                <div className="flex flex-wrap items-center gap-4 text-sm tabular-nums">
                  {pub.curtidas !== null && (
                    <span className="inline-flex items-center gap-1.5">
                      <Heart className="size-4 text-muted-foreground" />
                      {fmtNum(pub.curtidas)} curtidas
                    </span>
                  )}
                  {pub.comentarios !== null && (
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="size-4 text-muted-foreground" />
                      {fmtNum(pub.comentarios)} comentários
                    </span>
                  )}
                  {pub.alcance !== null && (
                    <span className="inline-flex items-center gap-1.5">
                      <Eye className="size-4 text-muted-foreground" />
                      {fmtNum(pub.alcance)} visualizações
                    </span>
                  )}
                </div>
              )}

              {pub.semLeitor && (
                <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
                  Esta publicação foi coletada antes de o app ler imagem e
                  carrossel. Analise o perfil de novo para ela ser lida.
                </p>
              )}

              {pub.laminas !== undefined && pub.laminas > 1 && (
                <Secao titulo={`Lâminas (${pub.laminas})`}>
                  <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                    {Array.from({ length: pub.laminas }, (_, i) => (
                      <img
                        key={i}
                        src={`/api/publicacoes/${pub.id}/lamina/${i + 1}`}
                        alt={`Lâmina ${i + 1}`}
                        loading="lazy"
                        className="h-44 w-auto shrink-0 rounded-md border"
                      />
                    ))}
                  </div>
                </Secao>
              )}

              {pub.pendente && (
                <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
                  Esta publicação ainda não foi lida. Quando a leitura terminar,
                  o resumo e a anatomia aparecem aqui.
                </p>
              )}

              {pub.nota === null && !pub.pendente && !pub.semLeitor && (
                <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
                  A nota compara curtidas, comentários e alcance com o resto do
                  perfil. Ela aparece quando a coleta trouxer esses números.
                </p>
              )}

              {pub.resumo && (
                <Secao titulo="O que a publicação faz">
                  <p className="text-sm leading-relaxed">{pub.resumo}</p>
                </Secao>
              )}

              {pub.descricaoVisual && (
                <Secao titulo="O que se vê">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pub.descricaoVisual}
                  </p>
                </Secao>
              )}

              {pub.anatomia.length > 0 && (
                <section className="space-y-3">
                  <p className="eyebrow">Anatomia</p>
                  <ol className="relative space-y-4 border-l pl-4">
                    {pub.anatomia.map((t, i) => (
                      <li key={i} className="relative">
                        <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-brand ring-4 ring-background" />
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="text-sm font-medium">
                            {NOME_TRECHO[t.tipo]}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {t.t}
                          </p>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {t.texto}
                        </p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {pub.rotulos.length > 0 && (
                <Secao titulo="Classificação">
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
                <Secao titulo="Texto na tela">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {pub.textoNaTela}
                  </p>
                </Secao>
              )}

              {pub.fala && (
                <Secao titulo="Fala">
                  <p className="max-h-60 overflow-y-auto text-sm leading-relaxed text-muted-foreground">
                    {pub.fala}
                  </p>
                </Secao>
              )}

              {pub.legenda && (
                <Secao titulo="Legenda">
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
