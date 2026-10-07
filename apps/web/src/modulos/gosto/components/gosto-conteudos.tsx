import { useMemo, useRef, useState } from "react"
import {
  Bookmark,
  CirclePlay,
  ExternalLink,
  Eye,
  Heart,
  Info,
  MessageCircle,
  X,
  type LucideIcon,
} from "lucide-react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import {
  dataCurta,
  fmtInteiro,
  fmtSeguidores,
  iniciais,
  linkDaConta,
  linkSeguro,
} from "../lib/formato"
import {
  avisoDoQueNaoSeGuarda,
  chipsDaConta,
  cortarLegenda,
  hashtagsDoItem,
  motivoDoVazio,
  passouDoLimite,
} from "../lib/itens"
import { useItensDaConta } from "../lib/queries"
import {
  nomeDaAcao,
  nomeDaNatureza,
  nomeDoFormatoDoItem,
  nomeDoValor,
  textoDaContagem,
} from "../lib/rotulos"
import type {
  Classe,
  ContaGosto,
  ItemDaConta,
  TipoInteracao,
} from "../lib/types"
import { ControleDeDecisao, SituacaoDaDecisao } from "./gosto-conta-linha"

/** O ícone da ação da pessoa em cada item. A palavra ("Salvou", "Curtiu") vai sempre ao lado: o ícone nunca fala sozinho. */
const ICONE_DA_ACAO: Record<TipoInteracao, LucideIcon> = {
  salvo: Bookmark,
  curtida: Heart,
  story_curtido: Heart,
  visto: Eye,
  post_visto: Eye,
  video_assistido: CirclePlay,
  comentario: MessageCircle,
}

/** O texto dos seguidores no cabeçalho: o número, ou o motivo de não haver. */
function textoDosSeguidores(conta: ContaGosto): string {
  if (conta.seguidores !== null)
    return t("gosto.itens.seguidores", {
      valor: fmtSeguidores(conta.seguidores),
    })
  return conta.seguidoresStatus === "nao_encontrada"
    ? t("gosto.itens.seguidoresNaoEncontrada")
    : t("gosto.itens.seguidoresNaoLidos")
}

/** Um conteúdo da lista: o que a pessoa fez, quando, a legenda (com "ver mais"), as hashtags, o que o Jev achou e o link. */
export function ItemDoPainel({ item }: { item: ItemDaConta }) {
  const [aberta, setAberta] = useState(false)
  const Icone = ICONE_DA_ACAO[item.tipo]
  const legenda = item.legenda.trim()
  const { curta, cortada } = useMemo(() => cortarLegenda(legenda), [legenda])
  const { visiveis, restantes } = useMemo(
    () => hashtagsDoItem(item.hashtags),
    [item.hashtags]
  )
  const link = item.url ? linkSeguro(item.url) : null

  return (
    // content-visibility deixa o navegador pular o desenho dos itens fora da tela: 200 itens continuam leves.
    <li className="space-y-2 p-3.5 [contain-intrinsic-size:auto_110px] [content-visibility:auto] sm:p-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Icone className="size-4 shrink-0 text-brand-soft" aria-hidden />
          {nomeDaAcao(item.tipo)}
        </span>
        <span aria-hidden className="text-muted-foreground">
          ·
        </span>
        <span className="text-muted-foreground">
          {nomeDoFormatoDoItem(item.formato)}
        </span>
        <span aria-hidden className="text-muted-foreground">
          ·
        </span>
        <time dateTime={item.interagiuEm} className="text-muted-foreground">
          {dataCurta(item.interagiuEm)}
        </time>
      </p>

      {legenda === "" ? (
        <p className="text-sm text-muted-foreground italic">
          {t("gosto.itens.semLegenda")}
        </p>
      ) : (
        <div className="space-y-0.5">
          <p className="text-sm leading-relaxed break-words whitespace-pre-line">
            {aberta || !cortada ? legenda : curta}
          </p>
          {cortada && (
            <button
              type="button"
              aria-expanded={aberta}
              onClick={() => setAberta((v) => !v)}
              className="rounded text-sm text-brand-soft underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:-my-3 max-sm:py-3"
            >
              {aberta ? t("gosto.itens.verMenos") : t("gosto.itens.verMais")}
            </button>
          )}
        </div>
      )}

      {visiveis.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {visiveis.map((tag) => (
            <li
              key={tag}
              className="max-w-full truncate rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
            >
              #{tag}
            </li>
          ))}
          {restantes > 0 && (
            <li
              title={t("gosto.itens.maisHashtags", { count: restantes })}
              className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground tabular-nums"
            >
              <span aria-hidden>+{fmtInteiro(restantes)}</span>
              <span className="sr-only">
                {t("gosto.itens.maisHashtags", { count: restantes })}
              </span>
            </li>
          )}
        </ul>
      )}

      {(item.natureza || item.tema || link) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {item.natureza && (
            <span
              title={t("gosto.itens.naturezaDica")}
              className="rounded-md border border-brand-soft/40 px-1.5 py-0.5 text-[11px] text-foreground"
            >
              {nomeDaNatureza(item.natureza)}
            </span>
          )}
          {item.tema && (
            <span
              title={t("gosto.itens.temaDica")}
              className="rounded-md border border-brand-soft/40 px-1.5 py-0.5 text-[11px] text-foreground"
            >
              {nomeDoValor(item.tema)}
            </span>
          )}
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded text-sm text-brand-soft underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:-my-3 max-sm:py-3"
            >
              {t("gosto.analise.aberturas.ver")}
              <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </div>
      )}
    </li>
  )
}

/** O corpo do painel: carrega só quando o painel abre, e mostra carregando, erro, vazio ou a lista. */
function CorpoDosConteudos({ conta }: { conta: ContaGosto }) {
  const consulta = useItensDaConta(conta.id)
  const r = consulta.data

  if (!r) {
    if (consulta.error)
      return (
        <div className="p-4 sm:p-5">
          <ErroDeCarga
            erro={consulta.error}
            aoTentar={() => void consulta.refetch()}
          />
        </div>
      )
    return (
      <div
        role="status"
        aria-label={t("gosto.itens.carregando")}
        className="space-y-3 p-4 sm:p-5"
      >
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20 w-full rounded-xl" />
        ))}
      </div>
    )
  }

  const chips = chipsDaConta(r.porTipo)
  const aviso = avisoDoQueNaoSeGuarda(r)

  return (
    <div className="space-y-4 p-4 sm:p-5">
      {(chips.length > 0 || aviso) && (
        <div className="space-y-2">
          {chips.length > 0 && (
            <ul className="flex flex-wrap items-center gap-1.5">
              {chips.map(({ tipo, n }) => (
                <li
                  key={tipo}
                  className="rounded-full border bg-accent/40 px-2 py-0.5 text-xs text-muted-foreground tabular-nums"
                >
                  {textoDaContagem(tipo, n)}
                </li>
              ))}
            </ul>
          )}
          {aviso && (
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
              <Info
                className="mt-0.5 size-3.5 shrink-0 text-brand-soft"
                aria-hidden
              />
              <span>{aviso}</span>
            </p>
          )}
        </div>
      )}

      {r.itens.length === 0 ? (
        <p className="rounded-xl border bg-accent/20 px-5 py-10 text-center font-medium">
          {t(`gosto.itens.vazio.${motivoDoVazio(r.porTipo)}`)}
        </p>
      ) : (
        <>
          {passouDoLimite(r.itens.length, r.total) && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("gosto.itens.mostrando", {
                mostrados: fmtInteiro(r.itens.length),
                total: fmtInteiro(r.total),
              })}
            </p>
          )}
          <ol
            aria-label={t("gosto.itens.lista", { usuario: conta.usuario })}
            className="divide-y rounded-xl border"
          >
            {r.itens.map((item) => (
              <ItemDoPainel key={item.id} item={item} />
            ))}
          </ol>
        </>
      )}
    </div>
  )
}

/**
 * O painel "Ver os conteúdos" de uma conta: o que a pessoa viu, curtiu, salvou e comentou dela, para lembrar quem é e decidir. Lê só o que o
 * app já guarda (grátis). O cabeçalho repete a decisão (o mesmo controle e a mesma mutação da linha), então a pessoa decide depois de ver.
 * `conta` é a última conta aberta e continua dada enquanto o painel fecha; `aberto` diz se ele está aberto. O foco vai para o painel ao
 * abrir, e `aoVoltarFoco` o devolve ao botão da linha ao fechar. Esc e o X fecham.
 */
export function PainelDosConteudos({
  conta,
  aberto,
  aoFechar,
  aoDecidir,
  aoVoltarFoco,
}: {
  conta: ContaGosto | null
  aberto: boolean
  aoFechar: () => void
  aoDecidir: (conta: ContaGosto, decisao: Classe | null) => void
  aoVoltarFoco: () => void
}) {
  const painel = useRef<HTMLDivElement>(null)
  return (
    <Sheet
      open={aberto && conta !== null}
      onOpenChange={(abrir) => {
        if (!abrir) aoFechar()
      }}
    >
      <SheetContent
        ref={painel}
        side="right"
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          painel.current?.focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          aoVoltarFoco()
        }}
        // No celular o painel ocupa a largura toda (o padrão do Sheet é 3/4); daí para cima, até 32 rem.
        className="gap-0 overflow-hidden p-0 outline-none data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
      >
        {conta && (
          <div key={conta.id} className="flex h-full min-h-0 flex-col">
            <SheetHeader className="gap-3 border-b p-4 pr-16 sm:p-5 sm:pr-16">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full border bg-accent text-sm font-semibold text-brand-soft"
                >
                  {iniciais(conta.nome, conta.usuario)}
                </span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <SheetTitle className="truncate text-base">
                    {conta.nome ?? conta.usuario}
                  </SheetTitle>
                  <a
                    href={linkDaConta(conta.usuario)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t("gosto.conta.abrir", { usuario: conta.usuario })}
                    className="inline-flex max-w-full items-center gap-1 rounded text-sm text-brand-soft underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:-my-3 max-sm:py-3"
                  >
                    <span className="truncate">@{conta.usuario}</span>
                    <ExternalLink className="size-3 shrink-0" aria-hidden />
                  </a>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {textoDosSeguidores(conta)}
                  </p>
                </div>
              </div>
              <SheetDescription className="sr-only">
                {t("gosto.itens.descricao")}
              </SheetDescription>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-xs text-muted-foreground">
                  {t("gosto.itens.decisao")}
                </span>
                <ControleDeDecisao conta={conta} aoDecidir={aoDecidir} />
              </div>
              <SituacaoDaDecisao conta={conta} />
            </SheetHeader>
            <SheetClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                title={t("gosto.itens.fechar")}
                aria-label={t("gosto.itens.fechar")}
                className="absolute top-3 right-3 max-sm:size-11"
              >
                <X aria-hidden />
              </Button>
            </SheetClose>
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
              <CorpoDosConteudos conta={conta} />
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
