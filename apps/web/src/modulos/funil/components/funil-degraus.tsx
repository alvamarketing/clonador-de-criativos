import { useEffect, useState, type ReactNode } from "react"
import { Link } from "react-router"
import {
  ArrowDown,
  Check,
  Copy,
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
import { AmostraDeAnuncios } from "./funil-amostra"
import { MetricasDoAnuncianteBloco } from "./funil-anunciante"
import type { FormularioDaPagina } from "../lib/types"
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
  // Modo Anúncios: as métricas do anunciante (criativos, criativo-dias, barra de idade) no lugar da contagem do pedido.
  if (d.metricas)
    return (
      <div className="space-y-2">
        <MetricasDoAnuncianteBloco metricas={d.metricas} />
        <AmostraDeAnuncios amostra={d.metricas.amostra} />
        {d.pedidoId && (
          <Link
            to={destinoDeAnuncios("site", d.pedidoId)}
            className="inline-block text-xs text-brand-soft underline underline-offset-4"
          >
            {/* No modo Anúncios o pedido é um só, o da palavra: a lista que abre é a de todos os anunciantes, não só deste. */}
            {t("funil.anuncios.verTodos")}
          </Link>
        )}
      </div>
    )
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
      {d.pedidoId && (
        <Link
          to={destinoDeAnuncios("site", d.pedidoId)}
          className="inline-block text-xs text-brand-soft underline underline-offset-4"
        >
          {t("funil.anuncios.ver")}
        </Link>
      )}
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
      {d.formulario && <FormularioDaPaginaBloco formulario={d.formulario} />}
    </div>
  )
}

/**
 * O formulário que a página mostra: os rótulos dos campos e o texto do botão, só texto. O app só lê o que está visível e nunca preenche
 * nem envia nada: aqui não há campo nem botão que se possa usar.
 */
function FormularioDaPaginaBloco({
  formulario,
}: {
  formulario: FormularioDaPagina
}) {
  return (
    <div className="space-y-1.5">
      <p className="eyebrow">{t("funil.formulario.titulo")}</p>
      {formulario.campos.length > 0 && (
        <ul
          aria-label={t("funil.formulario.campos")}
          className="flex flex-wrap gap-1.5"
        >
          {formulario.campos.map((campo, i) => (
            <li
              key={`${campo}-${i}`}
              className="max-w-full rounded-md border bg-background/60 px-2 py-0.5 text-xs [overflow-wrap:anywhere]"
            >
              {campo}
            </li>
          ))}
        </ul>
      )}
      {formulario.botao && (
        <p className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
          {t("funil.formulario.botao")}:{" "}
          <span className="font-medium text-foreground">
            {formulario.botao}
          </span>
        </p>
      )}
    </div>
  )
}

/**
 * O botão que copia um endereço só registrado (WhatsApp ou checkout de entrada). A cópia sai dentro do clique, que é quando o navegador
 * a permite. Se ele recusar, o endereço continua selecionável com um clique, para copiar à mão.
 */
function BotaoCopiarEndereco({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false)
  useEffect(() => {
    if (!copiado) return
    const espera = setTimeout(() => setCopiado(false), 3000)
    return () => clearTimeout(espera)
  }, [copiado])

  async function copiar() {
    try {
      if (!navigator.clipboard) throw new Error("sem área de transferência")
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  const rotulo = copiado
    ? t("funil.chamada.copiado")
    : t("funil.chamada.copiar")
  return (
    <button
      type="button"
      onClick={() => void copiar()}
      title={rotulo}
      aria-label={rotulo}
      className="inline-grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      {copiado ? (
        <Check className="size-3.5 text-ok" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
    </button>
  )
}

/** Um endereço da chamada: link quando foi lido de uma página; só texto selecionável, com o botão de copiar, quando é só registro. */
function EnderecoDaChamada({
  endereco,
  soRegistrado,
}: {
  endereco: Endereco
  soRegistrado: boolean
}) {
  if (!soRegistrado) return <EnderecoDe endereco={endereco} />
  return (
    <span className="inline-flex max-w-full items-start gap-1">
      <span className="min-w-0 [overflow-wrap:anywhere] select-all">
        {endereco.texto}
      </span>
      <BotaoCopiarEndereco texto={endereco.texto} />
    </span>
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
              <EnderecoDaChamada endereco={c} soRegistrado={d.soRegistrado} />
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
              <EnderecoDaChamada endereco={w} soRegistrado={d.soRegistrado} />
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
      {d.soRegistrado && (
        <li className="text-xs leading-snug text-muted-foreground">
          {t("funil.chamada.soRegistrado")}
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
