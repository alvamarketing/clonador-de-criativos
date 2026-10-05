import { useState, type ReactNode } from "react"
import { Link } from "react-router"
import {
  ArrowDown,
  ExternalLink,
  FileText,
  Link2,
  Megaphone,
  MessageCircle,
  MousePointerClick,
  Share2,
  ShoppingCart,
  Tag,
  TextCursorInput,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { FormatIcon } from "@/modulos/pesquisa/components/format-icon"
import { textoMaisAntigo } from "@/modulos/pesquisa/components/anuncios-util"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import { destinoDeAnuncios } from "@/modulos/pesquisa/lib/novo-pedido"
import { ehRede, redeDe } from "@/modulos/pesquisa/lib/redes"
import {
  formatosPresentes,
  nomeDaRede,
  rotuloDoTipo,
  textoDaFalta,
  type DadosDaChamada,
  type DadosDaPagina,
  type DadosDeAnuncios,
  type DadosDeRedes,
  type Degrau,
  type DegrausDoConcorrente,
  type Endereco,
} from "../lib/degraus"

/** O endereço de terceiros: só vira link se for http ou https. Sem link, aparece só o texto. */
function EnderecoDe({
  endereco,
  className,
}: {
  endereco: Endereco
  className?: string
}) {
  if (!endereco.url)
    return <span className={cn("break-all", className)}>{endereco.texto}</span>
  return (
    <a
      href={endereco.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex max-w-full items-center gap-1 break-all underline underline-offset-4",
        className
      )}
    >
      {endereco.texto}
      <ExternalLink
        className="size-3 shrink-0 text-muted-foreground"
        aria-hidden
      />
    </a>
  )
}

/**
 * O print da página, só o topo, com um clique para abrir a imagem inteira em outra aba. O endereço é o que o servidor mandou
 * (sem cabeçalho de projeto, como a miniatura da Pesquisa). Se a imagem não carregar, a miniatura some e o resto do degrau segue igual.
 */
function CapturaDoConcorrente({
  url,
  titulo,
}: {
  url: string
  titulo: string
}) {
  const [quebrada, setQuebrada] = useState(false)
  if (quebrada) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group block overflow-hidden rounded-lg border outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <img
        src={url}
        alt={t("pesquisa.google.pagina.captura.alt", { titulo })}
        loading="lazy"
        decoding="async"
        onError={() => setQuebrada(true)}
        className="h-40 w-full bg-accent/40 object-cover object-top"
      />
      <span className="flex items-center gap-1.5 border-t bg-accent/30 px-3 py-1.5 text-xs text-muted-foreground transition-colors group-hover:text-foreground">
        {t("pesquisa.google.pagina.captura.abrir")}
        <ExternalLink className="size-3 shrink-0" aria-hidden />
      </span>
    </a>
  )
}

function DeAnuncios({ d }: { d: DadosDeAnuncios }) {
  const formatos = formatosPresentes(d.formatos)
  const maisAntigo = textoMaisAntigo(d.diasDoMaisAntigo)
  return (
    <div className="space-y-2">
      <p className="text-sm tabular-nums">
        <b className="font-semibold">
          {t("pesquisa.anuncios.contagem", { count: d.total })}
        </b>{" "}
        · {t("pesquisa.anuncios.ativosNoAr", { n: d.ativos })}
      </p>
      {maisAntigo && (
        <p className="text-xs text-muted-foreground">{maisAntigo}</p>
      )}
      {formatos.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {formatos.map((f) => (
            <li
              key={f.formato}
              className="inline-flex items-center gap-1.5 rounded-full border bg-background/60 px-2 py-0.5 text-[11px] font-medium tabular-nums"
            >
              <FormatIcon formato={f.formato} className="size-3" />
              {nomeDoFormato(f.formato)} {f.n}
            </li>
          ))}
        </ul>
      )}
      {d.destino && (
        <p className="text-xs text-muted-foreground">
          {t("funil.anuncios.destinoRotulo")}{" "}
          <EnderecoDe endereco={d.destino} className="text-foreground" />
        </p>
      )}
      <Link
        to={destinoDeAnuncios("site", d.pedidoId)}
        className="inline-block text-xs text-brand-soft underline underline-offset-4"
      >
        {t("funil.anuncios.ver")}
      </Link>
    </div>
  )
}

function DaPagina({ d }: { d: DadosDaPagina }) {
  return (
    <div className="space-y-2">
      {d.capturaUrl && (
        <CapturaDoConcorrente url={d.capturaUrl} titulo={d.titulo} />
      )}
      <p className="text-sm font-medium break-words">{d.titulo}</p>
      <p className="text-xs text-muted-foreground">
        <EnderecoDe endereco={d.endereco} />
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Badge
          variant="outline"
          className={
            d.tipo === "venda_direta"
              ? "text-brand-soft"
              : "text-muted-foreground"
          }
        >
          {rotuloDoTipo(d.tipo)}
        </Badge>
        {d.preco && (
          <Badge
            variant="outline"
            className="gap-1 tabular-nums"
            title={t("funil.pagina.preco")}
          >
            <Tag aria-hidden />
            {d.preco}
          </Badge>
        )}
      </div>
      {d.promessa && (
        <div className="space-y-0.5">
          <p className="eyebrow">{t("funil.pagina.promessa")}</p>
          <p className="line-clamp-4 text-sm leading-relaxed break-words">
            {d.promessa}
          </p>
        </div>
      )}
      {d.oferta && (
        <div className="space-y-0.5">
          <p className="eyebrow">{t("funil.pagina.oferta")}</p>
          <p className="line-clamp-4 text-sm leading-relaxed break-words">
            {d.oferta}
          </p>
        </div>
      )}
    </div>
  )
}

function DaChamada({ d }: { d: DadosDaChamada }) {
  return (
    <ul className="space-y-2">
      {d.checkout.map((c, i) => (
        <li key={`c${i}`} className="flex items-start gap-2 text-sm">
          <ShoppingCart
            className="mt-0.5 size-4 shrink-0 text-brand-soft"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="font-medium">
              {c.plataforma
                ? t("funil.chamada.checkoutDe", { plataforma: c.plataforma })
                : t("funil.chamada.checkout")}
            </p>
            <p className="text-xs text-muted-foreground">
              <EnderecoDe endereco={c} />
            </p>
          </div>
        </li>
      ))}
      {d.whatsapp.map((w, i) => (
        <li key={`w${i}`} className="flex items-start gap-2 text-sm">
          <MessageCircle
            className="mt-0.5 size-4 shrink-0 text-ok"
            aria-hidden
          />
          <div className="min-w-0">
            <p className="font-medium">{t("funil.chamada.whatsapp")}</p>
            <p className="text-xs text-muted-foreground">
              <EnderecoDe endereco={w} />
            </p>
          </div>
        </li>
      ))}
      {d.formulario && (
        <li className="flex items-start gap-2 text-sm">
          <TextCursorInput
            className="mt-0.5 size-4 shrink-0 text-brand-soft"
            aria-hidden
          />
          <p className="font-medium">{t("funil.chamada.formulario")}</p>
        </li>
      )}
    </ul>
  )
}

function DeRedes({ d }: { d: DadosDeRedes }) {
  return (
    <ul className="space-y-1.5">
      {d.redes.map((r, i) => {
        const Icone = ehRede(r.rede) ? redeDe(r.rede).icone : Link2
        return (
          <li key={i} className="flex items-start gap-2 text-sm">
            <Icone
              className="mt-0.5 size-4 shrink-0 text-brand-soft"
              aria-hidden
            />
            <div className="min-w-0">
              <p className="font-medium">{nomeDaRede(r.rede)}</p>
              <p className="text-xs text-muted-foreground">
                <EnderecoDe endereco={r} />
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/** Um degrau: o título, o que se achou e, sem dado, o motivo escrito ("não encontrado"). Nunca some: sem dado, aparece apagado, com borda tracejada. */
function CaixaDoDegrau<D>({
  icone: Icone,
  titulo,
  degrau,
  ultimo,
  children,
}: {
  icone: LucideIcon
  titulo: string
  degrau: Degrau<D>
  ultimo: boolean
  children: (dados: D) => ReactNode
}) {
  return (
    <li className="space-y-1.5">
      <div
        className={cn(
          "space-y-2 rounded-lg border p-3",
          degrau.achado ? "bg-accent/30" : "border-dashed text-muted-foreground"
        )}
      >
        <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
          <Icone
            className={cn("size-3.5", degrau.achado && "text-brand-soft")}
            aria-hidden
          />
          {titulo}
        </p>
        {degrau.achado ? (
          children(degrau.dados)
        ) : (
          <p className="text-sm">{textoDaFalta(degrau.motivo)}</p>
        )}
      </div>
      {!ultimo && (
        <ArrowDown
          className="mx-auto size-4 text-muted-foreground"
          aria-hidden
        />
      )}
    </li>
  )
}

/** Os quatro degraus de um concorrente, em ordem vertical e ligados por setas: Anúncios, Página, Chamada e Redes. */
export function DegrausDaColuna({
  degraus,
}: {
  degraus: DegrausDoConcorrente
}) {
  return (
    <ol className="space-y-1.5">
      <CaixaDoDegrau
        icone={Megaphone}
        titulo={t("funil.degrau.anuncios")}
        degrau={degraus.anuncios}
        ultimo={false}
      >
        {(d) => <DeAnuncios d={d} />}
      </CaixaDoDegrau>
      <CaixaDoDegrau
        icone={FileText}
        titulo={t("funil.degrau.pagina")}
        degrau={degraus.pagina}
        ultimo={false}
      >
        {(d) => <DaPagina d={d} />}
      </CaixaDoDegrau>
      <CaixaDoDegrau
        icone={MousePointerClick}
        titulo={t("funil.degrau.chamada")}
        degrau={degraus.chamada}
        ultimo={false}
      >
        {(d) => <DaChamada d={d} />}
      </CaixaDoDegrau>
      <CaixaDoDegrau
        icone={Share2}
        titulo={t("funil.degrau.redes")}
        degrau={degraus.redes}
        ultimo
      >
        {(d) => <DeRedes d={d} />}
      </CaixaDoDegrau>
    </ol>
  )
}
