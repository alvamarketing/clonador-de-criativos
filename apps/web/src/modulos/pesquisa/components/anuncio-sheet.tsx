import type { ReactNode } from "react"
import { ExternalLink, Info } from "lucide-react"
import { ModuloAusente } from "@/components/modulo-ausente"
import { Encaixe } from "@/registro-modulos"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import {
  nomeDoFormato,
  nomeDoTrecho,
  rotuloLegivel,
} from "@/modulos/pesquisa/lib/analise"
import type { Anuncio, DadosAnuncio } from "@/modulos/pesquisa/lib/types"
import { IndicadorLeitura, SeloSituacao, SeloVariacoes } from "./anuncio-card"
import {
  motivoDeBloqueioAnuncio,
  nomePlataforma,
  textoDeDias,
  urlSegura,
} from "./anuncios-util"
import { Cover } from "./cover"
import { ScoreRing } from "@/components/score-ring"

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
  if (d.ativo)
    return inicio
      ? t("pesquisa.anuncio.desdeAindaNoAr", { inicio })
      : t("pesquisa.anuncio.aindaNoAr")
  if (inicio && d.fim)
    return t("pesquisa.anuncio.inicioAteFim", { inicio, fim: fmtData(d.fim) })
  return inicio
    ? t("pesquisa.anuncio.desdeEncerrado", { inicio })
    : t("pesquisa.anuncio.encerrado")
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
                    title={t("pesquisa.anuncio.paginaAnunciante")}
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
                {nomeDoFormato(a.formato)} · {textoDeDias(a.diasNoAr)}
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

        <Encaixe
          nome="pesquisa:clonar"
          props={{
            perfilId: a.perfilId,
            publicacaoId: a.id,
            motivo: bloqueio,
            voltarPara,
          }}
          fallback={
            <ModuloAusente
              modulo={t("pesquisa.clonar.modulo")}
              acao={t("pesquisa.clonar.acao")}
            />
          }
        />

        <p className="flex items-start gap-2 rounded-lg border bg-accent/40 p-3 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" />
          {a.notaAnuncio !== null
            ? t("pesquisa.anuncio.notaExplicacao", { nota: a.notaAnuncio })
            : t("pesquisa.anuncio.semNota")}
        </p>

        {a.laminas !== undefined && a.laminas > 1 && (
          <Secao titulo={t("pesquisa.post.laminas", { n: a.laminas })}>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
              {Array.from({ length: a.laminas }, (_, i) => (
                <img
                  key={i}
                  src={`/api/publicacoes/${a.id}/lamina/${i + 1}`}
                  alt={t("pesquisa.post.lamina", { n: i + 1 })}
                  loading="lazy"
                  className="h-44 w-auto shrink-0 rounded-md border"
                />
              ))}
            </div>
          </Secao>
        )}

        {d.titulo && (
          <Secao titulo={t("pesquisa.anuncio.titulo")}>
            <p className="text-sm leading-relaxed font-medium">{d.titulo}</p>
          </Secao>
        )}

        {d.texto && (
          <Secao titulo={t("pesquisa.anuncio.texto")}>
            <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {d.texto}
            </p>
          </Secao>
        )}

        <Secao titulo={t("pesquisa.anuncio.dados")}>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            {d.cta && (
              <Linha rotulo={t("pesquisa.anuncio.botao")}>{d.cta}</Linha>
            )}
            {destino && dominio && (
              <Linha rotulo={t("pesquisa.anuncio.destino")}>
                <LinkExterno
                  href={destino}
                  titulo={t("pesquisa.anuncio.destinoTitulo")}
                >
                  {dominio}
                </LinkExterno>
              </Linha>
            )}
            {d.plataformas.length > 0 && (
              <Linha rotulo={t("pesquisa.anuncio.ondeAparece")}>
                {d.plataformas.map(nomePlataforma).join(", ")}
              </Linha>
            )}
            <Linha rotulo={t("pesquisa.anuncio.periodo")}>{periodoDe(d)}</Linha>
            <Linha rotulo={t("pesquisa.anuncio.tempoNoAr")}>
              {a.diasNoAr === null
                ? t("pesquisa.anuncio.semDataInicioMaiuscula")
                : t("pesquisa.dias.contagem", { count: a.diasNoAr })}
            </Linha>
            <Linha rotulo={t("pesquisa.anuncio.variacoesRotulo")}>
              {d.duplicados > 1
                ? t("pesquisa.anuncio.versoes", { n: d.duplicados })
                : t("pesquisa.anuncio.umaVersao")}
            </Linha>
          </dl>
          {biblioteca && (
            <p className="pt-1 text-sm">
              <LinkExterno href={biblioteca}>
                {t("pesquisa.anuncio.verNaBiblioteca")}
              </LinkExterno>
            </p>
          )}
        </Secao>

        {a.semLeitor && (
          <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
            {t("pesquisa.anuncio.semLeitor")}
          </p>
        )}
        {a.pendente && (
          <p className="rounded-lg border bg-accent/40 p-3 text-sm text-muted-foreground">
            {t("pesquisa.anuncio.pendente")}
          </p>
        )}
        {a.falhou && (
          <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
            {t("pesquisa.anuncio.falhou")}
          </p>
        )}

        {a.resumo && (
          <Secao titulo={t("pesquisa.anuncio.oQueFaz")}>
            <p className="text-sm leading-relaxed">{a.resumo}</p>
          </Secao>
        )}

        {a.gancho && (
          <Secao titulo={t("pesquisa.trecho.gancho")}>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {a.gancho}
            </p>
          </Secao>
        )}

        {a.descricaoVisual && (
          <Secao titulo={t("pesquisa.post.oQueSeVe")}>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {a.descricaoVisual}
            </p>
          </Secao>
        )}

        {a.anatomia.length > 0 && (
          <section className="space-y-3">
            <p className="eyebrow">{t("pesquisa.post.anatomia")}</p>
            <ol className="relative space-y-4 border-l pl-4">
              {a.anatomia.map((trecho, i) => (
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

        {a.rotulos.length > 0 && (
          <Secao titulo={t("pesquisa.post.classificacao")}>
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
          <Secao titulo={t("pesquisa.post.textoNaTela")}>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {a.textoNaTela}
            </p>
          </Secao>
        )}

        {a.fala && (
          <Secao titulo={t("pesquisa.post.fala")}>
            <p className="max-h-60 overflow-y-auto text-sm leading-relaxed text-muted-foreground">
              {a.fala}
            </p>
          </Secao>
        )}
      </div>
    </>
  )
}
