import { useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { Check, ExternalLink, Link2, Star, type LucideIcon } from "lucide-react"
import { Campo } from "@/components/campo"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { linkDaPaginaNaBiblioteca } from "../lib/anunciante"
import {
  anuncianteDoFavorito,
  anuncianteLimpo,
  favoritosParaEscolher,
  interpretarPagina,
  MAX_NOME_DA_PAGINA,
  mesmaPagina,
} from "../lib/pessoa"
import { usePaginasConhecidas } from "../lib/queries"
import type { AnuncianteEscolhido, PaginaConhecida } from "../lib/types"

/** As duas maneiras de dizer quem, na ordem em que aparecem na tela. */
const ABAS = ["favoritos", "colar"] as const
type Aba = (typeof ABAS)[number]

const ICONE_DA_ABA: Record<Aba, LucideIcon> = {
  favoritos: Star,
  colar: Link2,
}

/**
 * Abas de verdade (tablist, tab, tabpanel), com as setas do teclado. O visual é o das outras escolhas do formulário (o `Segmentado`), mas
 * aqui cada opção troca um painel, e por isso o papel é de aba, não de escolha única.
 */
function Abas({ ativa, aoMudar }: { ativa: Aba; aoMudar: (aba: Aba) => void }) {
  const botoes = useRef<(HTMLButtonElement | null)[]>([])
  function teclado(ev: KeyboardEvent, i: number) {
    const passo =
      ev.key === "ArrowRight" || ev.key === "ArrowDown"
        ? 1
        : ev.key === "ArrowLeft" || ev.key === "ArrowUp"
          ? -1
          : 0
    if (!passo) return
    ev.preventDefault()
    const proxima = (i + passo + ABAS.length) % ABAS.length
    aoMudar(ABAS[proxima]!)
    botoes.current[proxima]?.focus()
  }
  return (
    <div
      role="tablist"
      aria-label={t("funil.novo.pessoa.comoDizer")}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border bg-muted p-1"
    >
      {ABAS.map((a, i) => {
        const Icone = ICONE_DA_ABA[a]
        const selecionada = a === ativa
        return (
          <button
            key={a}
            ref={(el) => {
              botoes.current[i] = el
            }}
            type="button"
            role="tab"
            id={`funil-aba-${a}`}
            aria-selected={selecionada}
            aria-controls={`funil-painel-${a}`}
            tabIndex={selecionada ? 0 : -1}
            onClick={() => aoMudar(a)}
            onKeyDown={(ev) => teclado(ev, i)}
            className={cn(
              "inline-flex h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:h-9",
              selecionada
                ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icone
              className={cn("size-4", selecionada && "text-brand-soft")}
              aria-hidden
            />
            {t(`funil.novo.pessoa.aba.${a}`)}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Uma página que se pode marcar. A linha toda é o alvo de toque (44 px) e leva o rótulo da caixa; o que vem em `rodape` (um link, por
 * exemplo) fica fora do rótulo, para clicar nele nunca marcar a página.
 */
function LinhaDePagina({
  grupo,
  marcada,
  aoMarcar,
  children,
  rodape,
}: {
  grupo: string
  marcada: boolean
  aoMarcar: () => void
  children: ReactNode
  rodape?: ReactNode
}) {
  return (
    <li
      className={cn(
        "rounded-lg border transition-colors",
        marcada && "border-brand-soft/60 bg-brand/5"
      )}
    >
      <label className="flex min-h-11 cursor-pointer items-start gap-3 p-3">
        <input
          type="radio"
          name={grupo}
          checked={marcada}
          onChange={aoMarcar}
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-[var(--brand)]"
        />
        <span className="min-w-0 flex-1 space-y-1">{children}</span>
      </label>
      {rodape && <div className="px-3 pb-3 pl-11">{rodape}</div>}
    </li>
  )
}

function LinkDaBiblioteca({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-6 items-center gap-1 text-xs text-brand-soft underline underline-offset-4"
    >
      {t("funil.novo.pessoa.conferir")}
      <ExternalLink className="size-3 shrink-0" aria-hidden />
    </a>
  )
}

function FavoritoDaLista({
  pagina,
  marcada,
  aoMarcar,
}: {
  pagina: PaginaConhecida
  marcada: boolean
  aoMarcar: () => void
}) {
  const link = linkDaPaginaNaBiblioteca(pagina.anuncianteId)
  return (
    <LinhaDePagina
      grupo="funil-pagina"
      marcada={marcada}
      aoMarcar={aoMarcar}
      rodape={link ? <LinkDaBiblioteca url={link} /> : null}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium [overflow-wrap:anywhere]">
          {pagina.etiquetaNome}
        </span>
        {pagina.favorita && (
          <Badge variant="outline" className="gap-1 text-warn">
            <Star className="fill-current" aria-hidden />
            {t("funil.novo.pessoa.favorita")}
          </Badge>
        )}
      </span>
      <span className="block text-xs [overflow-wrap:anywhere] text-muted-foreground">
        {t("funil.novo.pessoa.paginaNome", { nome: pagina.nome })}
      </span>
      <span className="block text-xs text-muted-foreground tabular-nums">
        {t("funil.novo.pessoa.anunciosVistos", {
          count: pagina.anunciosVistos,
        })}
      </span>
    </LinhaDePagina>
  )
}

/** A aba "Dos meus favoritos": as páginas de anúncios que o app já conhece, ligadas às etiquetas de Pessoas e negócios. Sem custo. */
function AbaFavoritos({
  escolhida,
  aoEscolher,
  irPara,
}: {
  escolhida: AnuncianteEscolhido | null
  aoEscolher: (a: AnuncianteEscolhido | null) => void
  irPara: (aba: Aba) => void
}) {
  const consulta = usePaginasConhecidas()
  if (consulta.isError)
    return (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    )
  if (!consulta.data)
    return (
      <div className="space-y-2" aria-busy>
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-16 w-full rounded-lg" />
      </div>
    )
  const lista = favoritosParaEscolher(consulta.data)
  if (lista.length === 0)
    return (
      <div className="space-y-3 rounded-lg border border-dashed p-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("funil.novo.pessoa.semFavoritos")}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => irPara("colar")}
          >
            {t("funil.novo.pessoa.aba.colar")}
          </Button>
        </div>
      </div>
    )
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="sr-only">
        {t("funil.novo.pessoa.aba.favoritos")}
      </legend>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("funil.novo.pessoa.favoritosTexto")}
      </p>
      <ul className="space-y-2">
        {lista.map((p) => {
          const pagina = anuncianteDoFavorito(p)
          return (
            <FavoritoDaLista
              key={p.etiquetaId + p.anuncianteId}
              pagina={p}
              marcada={mesmaPagina(escolhida, pagina)}
              aoMarcar={() => aoEscolher(pagina)}
            />
          )
        })}
      </ul>
    </fieldset>
  )
}

/**
 * A aba "Colar link ou número": o número da página, ou o link da Biblioteca de Anúncios com `view_all_page_id`. A página vale assim que o
 * texto é entendido; qualquer outro link mostra a orientação. O nome é opcional e só serve para a pessoa reconhecer o funil na lista.
 * Enter aqui nunca envia o formulário (o envio paga): só o botão Mapear o funil faz isso.
 */
function AbaColar({
  faltaEscolher,
  aoEscolher,
  aoLimpar,
}: {
  /** A pessoa já tentou enviar e nenhuma página está escolhida. */
  faltaEscolher: boolean
  aoEscolher: (a: AnuncianteEscolhido) => void
  aoLimpar: () => void
}) {
  const [texto, setTexto] = useState("")
  const [nome, setNome] = useState("")
  const [tocou, setTocou] = useState(false)
  const leitura = interpretarPagina(texto)

  function mudar(novoTexto: string, novoNome: string) {
    setTexto(novoTexto)
    setNome(novoNome)
    const r = interpretarPagina(novoTexto)
    if (!r.ok) return aoLimpar()
    const pagina = anuncianteLimpo({ id: r.id, nome: novoNome })
    if (pagina) aoEscolher(pagina)
  }
  const semEnter = (ev: KeyboardEvent) => {
    if (ev.key === "Enter") ev.preventDefault()
  }
  const erro =
    !leitura.ok && leitura.motivo !== "vazio" && (tocou || faltaEscolher)
      ? t(
          leitura.motivo === "numero"
            ? "funil.novo.pessoa.erroNumero"
            : "funil.novo.pessoa.erroLink"
        )
      : faltaEscolher && !leitura.ok
        ? t("funil.novo.pessoa.erroVazio")
        : null
  const link = leitura.ok ? linkDaPaginaNaBiblioteca(leitura.id) : null

  return (
    <div className="space-y-4">
      <Campo
        id="funil-pagina-link"
        rotulo={t("funil.novo.pessoa.campoLink")}
        destaque
        dica={t("funil.novo.pessoa.dicaLink")}
        erro={erro}
      >
        <Input
          id="funil-pagina-link"
          value={texto}
          onChange={(e) => mudar(e.target.value, nome)}
          onBlur={() => setTocou(true)}
          onKeyDown={semEnter}
          placeholder={t("funil.novo.pessoa.exemploLink")}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={erro !== null}
          aria-describedby={
            erro ? "funil-pagina-link-erro" : "funil-pagina-link-dica"
          }
        />
      </Campo>
      <Campo
        id="funil-pagina-nome-colada"
        rotulo={t("funil.novo.pessoa.campoNomeColado")}
        dica={t("funil.novo.pessoa.dicaNomeColado")}
      >
        <Input
          id="funil-pagina-nome-colada"
          value={nome}
          onChange={(e) => mudar(texto, e.target.value)}
          onKeyDown={semEnter}
          maxLength={MAX_NOME_DA_PAGINA}
          autoComplete="off"
          aria-describedby="funil-pagina-nome-colada-dica"
        />
      </Campo>
      {leitura.ok && link && (
        <p
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
        >
          <span>
            {t("funil.novo.pessoa.paginaEntendida", { id: leitura.id })}
          </span>
          <LinkDaBiblioteca url={link} />
        </p>
      )}
    </div>
  )
}

/**
 * "Quem entender": as duas maneiras de dizer a página de anúncios (favoritos, link ou número) e a página escolhida à vista, com um link
 * para conferir na Biblioteca de Anúncios. A escolha é uma só e fica ao trocar de aba.
 */
export function NovoFunilPessoa({
  escolhida,
  aoEscolher,
  tentou,
}: {
  escolhida: AnuncianteEscolhido | null
  aoEscolher: (a: AnuncianteEscolhido | null) => void
  /** A pessoa já tentou enviar: sem página escolhida, o aviso aparece. */
  tentou: boolean
}) {
  const [aba, setAba] = useState<Aba>("favoritos")
  // De qual aba veio a escolha: ao apagar o texto colado, só some a escolha que ele fez.
  const [origem, setOrigem] = useState<Aba | null>(null)
  // Trocar a página que veio do texto colado também limpa o texto: ele não pode seguir válido na tela sem ser a escolha.
  const [versaoDoColar, setVersaoDoColar] = useState(0)
  const escolher = (a: AnuncianteEscolhido | null, de: Aba) => {
    setOrigem(a ? de : null)
    aoEscolher(a)
  }
  const limparSe = (de: Aba) => {
    if (origem === de) escolher(null, de)
  }
  const link = escolhida ? linkDaPaginaNaBiblioteca(escolhida.id) : null
  const faltaEscolher = tentou && escolhida === null

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className="eyebrow">{t("funil.novo.pessoa.titulo")}</p>
        <Abas ativa={aba} aoMudar={setAba} />
      </div>
      {/* Os dois painéis ficam montados e só o da aba aparece: o texto colado não se perde ao trocar de aba. */}
      {ABAS.map((a) => (
        <div
          key={a}
          role="tabpanel"
          id={`funil-painel-${a}`}
          aria-labelledby={`funil-aba-${a}`}
          hidden={aba !== a}
          className="min-w-0"
        >
          {a === "favoritos" && (
            <AbaFavoritos
              escolhida={escolhida}
              aoEscolher={(p) => escolher(p, "favoritos")}
              irPara={setAba}
            />
          )}
          {a === "colar" && (
            <AbaColar
              key={versaoDoColar}
              faltaEscolher={faltaEscolher}
              aoEscolher={(p) => escolher(p, "colar")}
              aoLimpar={() => limparSe("colar")}
            />
          )}
        </div>
      ))}

      {escolhida ? (
        <div
          role="status"
          className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-lg border border-brand-soft/60 bg-brand/5 p-3"
        >
          <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs text-muted-foreground">
              {t("funil.novo.pessoa.escolhida")}
            </p>
            <p className="text-sm font-medium [overflow-wrap:anywhere]">
              {escolhida.nome}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {t("funil.novo.pessoa.numeroDaPagina", { id: escolhida.id })}
            </p>
            {link && <LinkDaBiblioteca url={link} />}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (origem === "colar") setVersaoDoColar((v) => v + 1)
              escolher(null, aba)
            }}
            title={t("funil.novo.pessoa.trocarDica")}
            className="h-11 sm:h-7"
          >
            {t("funil.novo.pessoa.trocar")}
          </Button>
        </div>
      ) : (
        <p
          role={faltaEscolher ? "alert" : "status"}
          className={cn(
            "text-xs leading-relaxed",
            faltaEscolher ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {t("funil.novo.pessoa.semEscolha")}
        </p>
      )}
    </div>
  )
}
