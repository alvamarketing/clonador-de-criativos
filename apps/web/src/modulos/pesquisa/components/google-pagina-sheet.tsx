import type { ReactNode } from "react"
import { ExternalLink, ScanEye } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { temChave, idiomaAtual, t } from "@/lib/i18n"
import { legivel, urlSegura, type PaginaDaBusca } from "@/modulos/pesquisa/lib/google"
import { blocosDaImagem } from "@/modulos/pesquisa/lib/google-captura"
import { CapturaDaPagina } from "./google-captura"

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <p className="eyebrow">{titulo}</p>
      {children}
    </section>
  )
}

/** Texto traduzido de um valor que o servidor devolve; sem tradução, o valor com os sublinhados trocados por espaço. */
function textoDe(chave: string, valor: string) {
  return temChave(idiomaAtual(), chave) ? t(chave) : legivel(valor)
}

function Endereco({ href, children }: { href: string; children: ReactNode }) {
  const seguro = urlSegura(href)
  if (!seguro) return <span className="break-all">{children}</span>
  return (
    <a href={seguro} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all underline underline-offset-4">
      {children}
      <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
    </a>
  )
}

/** O que a IA viu na página, só do que está escrito nela. Campo vazio fica de fora. */
export function GooglePaginaSheet({ buscaId, pagina, aoFechar }: { buscaId: string; pagina: PaginaDaBusca | null; aoFechar: () => void }) {
  return (
    <Sheet open={pagina !== null} onOpenChange={(aberto) => !aberto && aoFechar()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-lg">
        {pagina && <Conteudo buscaId={buscaId} p={pagina} />}
      </SheetContent>
    </Sheet>
  )
}

function Conteudo({ buscaId, p }: { buscaId: string; p: PaginaDaBusca }) {
  const l = p.leitura
  const blocos = l ? blocosDaImagem(l) : null
  const links = p.links
  const temLinks = Boolean(links.redes?.length || links.whatsapp?.length || links.checkout?.length)
  return (
    <div className="space-y-6 p-5">
      <SheetHeader className="p-0">
        <SheetTitle className="text-xl break-words">{p.titulo || p.dominio}</SheetTitle>
        <SheetDescription className="break-all">
          #{p.posicao} · <Endereco href={p.url}>{p.dominio}</Endereco>
        </SheetDescription>
      </SheetHeader>

      {p.temCaptura && <CapturaDaPagina key={p.id} buscaId={buscaId} paginaId={p.id} titulo={p.titulo || p.dominio} />}

      {!l && (
        <>
          {p.trecho && (
            <Secao titulo={t("pesquisa.google.pagina.trechoDoGoogle")}>
              <p className="text-sm leading-relaxed">{p.trecho}</p>
            </Secao>
          )}
          <p className="text-sm text-muted-foreground">{t("pesquisa.google.pagina.naoLida")}</p>
        </>
      )}

      {l && blocos && (
        <>
          {blocos.comImagem && (
            <Badge variant="outline" title={t("pesquisa.google.pagina.leituraComImagemDica")} className="gap-1 text-muted-foreground">
              <ScanEye aria-hidden />
              {t("pesquisa.google.pagina.leituraComImagem")}
            </Badge>
          )}
          {l.resumo && <p className="text-sm leading-relaxed">{l.resumo}</p>}
          {l.promessaPrincipal && (
            <Secao titulo={t("pesquisa.google.pagina.promessa")}>
              <p className="text-base leading-snug font-medium">{l.promessaPrincipal}</p>
            </Secao>
          )}
          {l.publico && (
            <Secao titulo={t("pesquisa.google.pagina.publico")}>
              <p className="text-sm">{l.publico}</p>
            </Secao>
          )}
          {(l.oferta.descricao || l.oferta.preco || l.oferta.condicoes.length > 0 || l.oferta.garantia) && (
            <Secao titulo={t("pesquisa.google.pagina.oferta")}>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                {l.oferta.descricao && (
                  <>
                    <dt className="text-muted-foreground">{t("pesquisa.google.pagina.ofertaO")}</dt>
                    <dd className="min-w-0 break-words">{l.oferta.descricao}</dd>
                  </>
                )}
                {l.oferta.preco && (
                  <>
                    <dt className="text-muted-foreground">{t("pesquisa.google.pagina.preco")}</dt>
                    <dd className="min-w-0 font-medium break-words">{l.oferta.preco}</dd>
                  </>
                )}
                {l.oferta.garantia && (
                  <>
                    <dt className="text-muted-foreground">{t("pesquisa.google.pagina.garantia")}</dt>
                    <dd className="min-w-0 break-words">{l.oferta.garantia}</dd>
                  </>
                )}
              </dl>
              {l.oferta.condicoes.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
                  {l.oferta.condicoes.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              )}
            </Secao>
          )}
          {l.urgencia && (
            <Secao titulo={t("pesquisa.google.pagina.urgencia")}>
              <p className="text-sm">{l.urgencia}</p>
            </Secao>
          )}
          {l.provasSociais.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.provas")}>
              <ul className="space-y-1.5 text-sm">
                {l.provasSociais.map((x, i) => (
                  <li key={i}>
                    <span className="text-xs text-muted-foreground">{textoDe(`pesquisa.google.prova.${x.tipo}`, x.tipo)}: </span>
                    {x.texto}
                  </li>
                ))}
              </ul>
            </Secao>
          )}
          {l.objecoesTratadas.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.objecoes")}>
              <ul className="space-y-1.5 text-sm">
                {l.objecoesTratadas.map((x, i) => (
                  <li key={i}>
                    <b className="font-medium">{x.objecao}</b>
                    {x.como && <span className="text-muted-foreground"> {x.como}</span>}
                  </li>
                ))}
              </ul>
            </Secao>
          )}
          {l.estrutura.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.estrutura")}>
              <ol className="list-decimal space-y-0.5 pl-5 text-sm">
                {l.estrutura.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ol>
            </Secao>
          )}
          {l.chamadas.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.chamadas")}>
              <ul className="flex flex-wrap gap-1.5">
                {l.chamadas.map((c, i) => (
                  <li key={i} className="rounded-full border bg-accent/40 px-2.5 py-1 text-xs">
                    {c.texto}
                    <span className="text-muted-foreground"> · {textoDe(`pesquisa.google.destino.${c.destino}`, c.destino)}</span>
                  </li>
                ))}
              </ul>
            </Secao>
          )}
          {blocos.midia && (
            <Secao titulo={t("pesquisa.google.pagina.midia.titulo")}>
              {blocos.midia.selos.length > 0 && (
                <ul className="flex flex-wrap gap-1.5">
                  {blocos.midia.selos.map((x) => (
                    <li key={x} className="rounded-full border px-2.5 py-1 text-xs">
                      {x}
                    </li>
                  ))}
                </ul>
              )}
              {blocos.midia.observacao && <p className="text-sm break-words text-muted-foreground">{blocos.midia.observacao}</p>}
            </Secao>
          )}
          {blocos.contatos.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.contatos")}>
              <ul className="space-y-0.5 text-sm">
                {blocos.contatos.map((x) => (
                  <li key={x} className="break-words">
                    {x}
                  </li>
                ))}
              </ul>
            </Secao>
          )}
          {l.tomDeVoz && (
            <Secao titulo={t("pesquisa.google.pagina.tom")}>
              <p className="text-sm">{l.tomDeVoz}</p>
            </Secao>
          )}
          {l.incerto.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.incerto")}>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
                {l.incerto.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </Secao>
          )}
          {blocos.ilegivel.length > 0 && (
            <Secao titulo={t("pesquisa.google.pagina.ilegivel")}>
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted-foreground">
                {blocos.ilegivel.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Secao>
          )}
        </>
      )}

      {(p.precos.length > 0 || p.sinalDeCompra) && (
        <Secao titulo={t("pesquisa.google.pagina.varredura")}>
          {p.precos.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {p.precos.map((x, i) => (
                <li key={`${x.texto}-${i}`} className="rounded-full border px-2.5 py-1 text-xs">
                  {x.texto}
                  <span className="text-muted-foreground"> · {t(`pesquisa.google.precoTipo.${x.tipo}`)}</span>
                </li>
              ))}
            </ul>
          )}
          {p.sinalDeCompra && <p className="text-sm">{t("pesquisa.google.pagina.sinalDeCompra")}</p>}
          <p className="text-xs text-muted-foreground">{t("pesquisa.google.pagina.varreduraNota")}</p>
        </Secao>
      )}

      {temLinks && (
        <Secao titulo={t("pesquisa.google.pagina.enderecos")}>
          <ul className="space-y-1 text-sm">
            {links.redes?.map((r) => (
              <li key={r.url}>
                <span className="text-xs text-muted-foreground">{r.rede}: </span>
                <Endereco href={r.url}>{r.url.replace(/^https?:\/\/(www\.)?/, "")}</Endereco>
              </li>
            ))}
            {links.whatsapp?.map((w) => (
              <li key={w}>
                <span className="text-xs text-muted-foreground">WhatsApp: </span>
                <Endereco href={w}>{w.replace(/^https?:\/\//, "")}</Endereco>
              </li>
            ))}
            {links.checkout?.map((c) => (
              <li key={c.url}>
                <span className="text-xs text-muted-foreground">{t("pesquisa.google.pagina.checkout", { plataforma: c.plataforma })}: </span>
                <Endereco href={c.url}>{c.url.replace(/^https?:\/\//, "")}</Endereco>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t("pesquisa.google.pagina.enderecosNota")}</p>
        </Secao>
      )}

      {p.rotulos.length > 0 && (
        <Secao titulo={t("pesquisa.google.pagina.rotulos")}>
          <ul className="flex flex-wrap gap-1.5">
            {p.rotulos.map((r) => {
              const [dim = "", valor = ""] = r.split(": ")
              return (
                <li key={r} className="rounded-full border px-2.5 py-1 text-xs">
                  {textoDe(`pesquisa.google.dimensao.${dim}`, dim)}: {textoDe(`pesquisa.google.valor.${dim}.${valor}`, valor)}
                </li>
              )
            })}
          </ul>
        </Secao>
      )}

      <a
        href={urlSegura(p.url) ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4"
      >
        {t("pesquisa.google.pagina.abrir")}
        <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </div>
  )
}
