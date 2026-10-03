import type { ReactNode } from "react"
import { Link } from "react-router"
import { ExternalLink, Info, Wand2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { fmtData, NOME_FORMATO, rotuloLegivel } from "@/lib/analise"
import type { Anuncio, DadosAnuncio, TipoTrecho } from "@/lib/types"
import { IndicadorLeitura, SeloSituacao, SeloVariacoes } from "./anuncio-card"
import {
  linkDeClonar,
  motivoDeBloqueioAnuncio,
  nomePlataforma,
  textoDeDias,
  urlSegura,
} from "./anuncios-util"
import { Cover } from "./cover"
import { ScoreRing } from "./score-ring"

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

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <p className="eyebrow">{titulo}</p>
      {children}
    </section>
  )
}

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  )
}

function periodoDe(d: DadosAnuncio): string {
  const inicio = d.inicio ? fmtData(d.inicio) : null
  if (d.ativo) return inicio ? `Desde ${inicio}, ainda no ar` : "Ainda no ar"
  if (inicio && d.fim) return `${inicio} até ${fmtData(d.fim)}`
  return inicio ? `Desde ${inicio}, encerrado` : "Encerrado"
}

function LinkExterno({
  href,
  children,
  titulo,
}: {
  href: string
  children: ReactNode
  titulo?: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={titulo}
      className="inline-flex max-w-full items-center gap-1 text-brand-soft underline-offset-4 hover:underline"
    >
      <span className="min-w-0 break-all">{children}</span>
      <ExternalLink className="size-3 shrink-0" />
    </a>
  )
}

/** Painel lateral de um anúncio. `voltarPara` é a página a que o clone volta. */
export function AnuncioSheet({
  anuncio: a,
  voltarPara,
  aoFechar,
}: {
  anuncio: Anuncio | null
  voltarPara: string
  aoFechar: () => void
}) {
  return (
    <Sheet open={a !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <SheetContent
        side="right"
        className="w-full gap-0 overflow-y-auto p-0 sm:max-w-md"
      >
        {a && <Conteudo anuncio={a} voltarPara={voltarPara} />}
      </SheetContent>
    </Sheet>
  )
}

function Conteudo({
  anuncio: a,
  voltarPara,
}: {
  anuncio: Anuncio
  voltarPara: string
}) {
  const d = a.anuncio
  const bloqueio = motivoDeBloqueioAnuncio(a)
  const pagina = urlSegura(d.pageUrl)
  const biblioteca = urlSegura(a.bibliotecaUrl)
  const destino = urlSegura(d.destino)
  const dominio = d.dominioExibido ?? d.dominio

  return (
    <>
      <Cover pub={a} grande className="aspect-[16/11] w-full shrink-0" />
      <div className="space-y-6 p-5">
        <SheetHeader className="p-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <SheetTitle className="text-xl break-words">
                {pagina ? (
                  <a
                    href={pagina}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir a página do anunciante em outra aba"
                    className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
                  >
                    {a.anunciante}
                    <ExternalLink className="size-3.5 shrink-0 text-muted-foreground" />
                  </a>
                ) : (
                  a.anunciante
                )}
              </SheetTitle>
              <SheetDescription>
                {NOME_FORMATO[a.formato]} · {textoDeDias(a.diasNoAr)}
              </SheetDescription>
            </div>
            {a.notaAnuncio !== null && (
              <ScoreRing
                nota={a.notaAnuncio}
                tamanho={52}
                className="shrink-0"
              />
            )}
          </div>
        </SheetHeader>

        <div className="flex flex-wrap items-center gap-2">
          <SeloSituacao ativo={d.ativo} />
          {d.duplicados > 1 && <SeloVariacoes n={d.duplicados} />}
          <IndicadorLeitura anuncio={a} />
        </div>

        <div className="space-y-1.5">
          {bloqueio ? (
            <>
              <Button disabled className="w-full gap-2">
                <Wand2 className="size-4" />
                Clonar este criativo
              </Button>
              <p className="text-xs text-muted-foreground">{bloqueio}</p>
            </>
          ) : (
            <Button asChild className="w-full gap-2">
              <Link to={linkDeClonar(a, voltarPara)}>
                <Wand2 className="size-4" />
                Clonar este criativo
              </Link>
            </Button>
          )}
        </div>

        <p className="flex items-start gap-2 rounded-lg border bg-accent/40 p-3 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" />
          {a.notaAnuncio !== null
            ? `Nota ${a.notaAnuncio} de 100: 80% é há quanto tempo o anúncio está no ar, comparado aos outros deste pedido, e 20% é a clareza da leitura. Quem roda há mais tempo costuma ser o que vende.`
            : "A nota aparece quando a leitura termina e o pedido tem pelo menos 3 anúncios para comparar."}
        </p>

        {a.laminas !== undefined && a.laminas > 1 && (
          <Secao titulo={`Lâminas (${a.laminas})`}>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
              {Array.from({ length: a.laminas }, (_, i) => (
                <img
                  key={i}
                  src={`/api/publicacoes/${a.id}/lamina/${i + 1}`}
                  alt={`Lâmina ${i + 1}`}
                  loading="lazy"
                  className="h-44 w-auto shrink-0 rounded-md border"
                />
              ))}
            </div>
          </Secao>
        )}

        {d.titulo && (
          <Secao titulo="Título">
            <p className="text-sm leading-relaxed font-medium">{d.titulo}</p>
          </Secao>
        )}

        {d.texto && (
          <Secao titulo="Texto do anúncio">
            <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {d.texto}
            </p>
          </Secao>
        )}

        <Secao titulo="Dados do anúncio">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            {d.cta && <Linha rotulo="Botão">{d.cta}</Linha>}
            {destino && dominio && (
              <Linha rotulo="Destino">
                <LinkExterno
                  href={destino}
                  titulo="Abrir a página de destino em outra aba"
                >
                  {dominio}
                </LinkExterno>
              </Linha>
            )}
            {d.plataformas.length > 0 && (
              <Linha rotulo="Onde aparece">
                {d.plataformas.map(nomePlataforma).join(", ")}
              </Linha>
            )}
            <Linha rotulo="Período">{periodoDe(d)}</Linha>
            <Linha rotulo="Tempo no ar">
              {a.diasNoAr === null
                ? "Sem data de início"
                : `${a.diasNoAr} ${a.diasNoAr === 1 ? "dia" : "dias"}`}
            </Linha>
            <Linha rotulo="Variações">
              {d.duplicados > 1
                ? `${d.duplicados} versões do mesmo anúncio`
                : "Só uma versão"}
            </Linha>
          </dl>
          {biblioteca && (
            <p className="pt-1 text-sm">
              <LinkExterno href={biblioteca}>Ver na Ad Library</LinkExterno>
            </p>
          )}
        </Secao>

        {a.semLeitor && (
          <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
            Este anúncio foi coletado antes de o app ler imagem e carrossel,
            então ainda não tem leitura.
          </p>
        )}
        {a.pendente && (
          <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
            Este anúncio ainda não foi lido. Quando a leitura terminar, o resumo
            e a anatomia aparecem aqui.
          </p>
        )}
        {a.falhou && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            A leitura deste anúncio falhou. O texto e os dados acima vieram
            direto da Ad Library.
          </p>
        )}

        {a.resumo && (
          <Secao titulo="O que o anúncio faz">
            <p className="text-sm leading-relaxed">{a.resumo}</p>
          </Secao>
        )}

        {a.gancho && (
          <Secao titulo="Gancho">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {a.gancho}
            </p>
          </Secao>
        )}

        {a.descricaoVisual && (
          <Secao titulo="O que se vê">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {a.descricaoVisual}
            </p>
          </Secao>
        )}

        {a.anatomia.length > 0 && (
          <section className="space-y-3">
            <p className="eyebrow">Anatomia</p>
            <ol className="relative space-y-4 border-l pl-4">
              {a.anatomia.map((t, i) => (
                <li key={i} className="relative">
                  <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-brand ring-4 ring-background" />
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium">{NOME_TRECHO[t.tipo]}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {t.t}
                    </p>
                  </div>
                  <p className="text-sm text-muted-foreground">{t.texto}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {a.rotulos.length > 0 && (
          <Secao titulo="Classificação">
            <div className="flex flex-wrap gap-1.5">
              {a.rotulos.map((r) => (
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

        {a.textoNaTela && (
          <Secao titulo="Texto na tela">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {a.textoNaTela}
            </p>
          </Secao>
        )}

        {a.fala && (
          <Secao titulo="Fala">
            <p className="max-h-60 overflow-y-auto text-sm leading-relaxed text-muted-foreground">
              {a.fala}
            </p>
          </Secao>
        )}
      </div>
    </>
  )
}
