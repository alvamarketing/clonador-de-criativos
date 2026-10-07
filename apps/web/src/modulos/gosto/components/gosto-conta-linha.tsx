import { memo } from "react"
import {
  BadgeCheck,
  Building2,
  Check,
  ExternalLink,
  EyeOff,
  Lightbulb,
  ListVideo,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { jaAcompanhada } from "../lib/acompanhar"
import { decisaoDoClique } from "../lib/contas"
import { fmtSeguidores, iniciais, linkDaConta } from "../lib/formato"
import {
  motivosEmPalavras,
  nomeDaClasse,
  textoDaContagem,
} from "../lib/rotulos"
import { TIPOS_DE_INTERACAO, type Classe, type ContaGosto } from "../lib/types"
import { BotaoDeAcompanhar, SeloAcompanhando } from "./gosto-acompanhar"

/** Os três botões de decisão: o ícone de cada classe. A legenda da lista diz o que cada um quer dizer. */
export const ICONE_DA_CLASSE: Record<Classe, LucideIcon> = {
  interesse: Lightbulb,
  relacao: Users,
  ignorar: EyeOff,
}
const CLASSES: readonly Classe[] = ["interesse", "relacao", "ignorar"]

/**
 * O controle de decisão: três botões só de ícone, cada um com dica (`title`) e nome para leitor de tela. A decisão da pessoa fica marcada
 * (cor cheia). A sugestão do app aparece só como um contorno suave no botão sugerido, enquanto a pessoa não decidiu. Clicar no marcado desmarca.
 */
export function ControleDeDecisao({
  conta,
  aoDecidir,
}: {
  conta: ContaGosto
  aoDecidir: (conta: ContaGosto, decisao: Classe | null) => void
}) {
  return (
    <div
      role="group"
      aria-label={t("gosto.decisao.grupo", { usuario: conta.usuario })}
      className="inline-flex shrink-0 gap-1"
    >
      {CLASSES.map((classe) => {
        const Icone = ICONE_DA_CLASSE[classe]
        const marcado = conta.decisao === classe
        const sugerido = conta.decisao === null && conta.sugestao === classe
        const dica = marcado
          ? t("gosto.decisao.desmarcar", { classe: nomeDaClasse(classe) })
          : sugerido
            ? t("gosto.decisao.marcarSugerido", {
                classe: nomeDaClasse(classe),
              })
            : t("gosto.decisao.marcar", { classe: nomeDaClasse(classe) })
        return (
          <button
            key={classe}
            type="button"
            aria-pressed={marcado}
            data-decisao={classe}
            title={dica}
            aria-label={dica}
            onClick={() =>
              aoDecidir(conta, decisaoDoClique(conta.decisao, classe))
            }
            className={cn(
              "grid size-8 place-items-center rounded-lg border text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:size-11",
              marcado &&
                "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
              sugerido &&
                "border-brand-soft/70 text-brand-soft ring-2 ring-brand-soft/25"
            )}
          >
            <Icone className="size-4" aria-hidden />
          </button>
        )
      })}
    </div>
  )
}

/** O que a conta tem de decisão: "Você marcou: Interesse", ou a sugestão do app com os motivos, ou nada. Aparece na linha e no cabeçalho do painel. */
export function SituacaoDaDecisao({ conta }: { conta: ContaGosto }) {
  if (conta.decisao)
    return (
      <p className="flex items-center gap-1.5 text-xs text-foreground">
        <Check className="size-3.5 shrink-0 text-ok" aria-hidden />
        {t("gosto.conta.voceMarcou", { classe: nomeDaClasse(conta.decisao) })}
      </p>
    )
  if (!conta.sugestao) return null
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <Sparkles
        className="mt-0.5 size-3.5 shrink-0 text-brand-soft"
        aria-hidden
      />
      <span>
        {conta.motivos.length > 0
          ? t("gosto.conta.sugestaoComMotivos", {
              classe: nomeDaClasse(conta.sugestao),
              motivos: motivosEmPalavras(conta.motivos),
            })
          : t("gosto.conta.sugestao", { classe: nomeDaClasse(conta.sugestao) })}
      </span>
    </p>
  )
}

/** Uma conta na lista. Só se redesenha quando a própria conta muda. */
export const LinhaDaConta = memo(function LinhaDaConta({
  conta,
  aoDecidir,
  aoAcompanhar,
  aoVerConteudos,
  enviando,
}: {
  conta: ContaGosto
  aoDecidir: (conta: ContaGosto, decisao: Classe | null) => void
  aoAcompanhar: (conta: ContaGosto) => void
  /** Abre o painel com o que a pessoa viu, curtiu e salvou desta conta. Recebe o botão, para o foco voltar a ele ao fechar. */
  aoVerConteudos: (conta: ContaGosto, botao: HTMLElement) => void
  /** O pedido de acompanhar desta conta está a caminho: o botão fica desligado. */
  enviando: boolean
}) {
  const acompanhada = jaAcompanhada(conta)
  const naoEncontrada = conta.seguidoresStatus === "nao_encontrada"
  const contagens = TIPOS_DE_INTERACAO.filter(
    (tipo) => (conta.contagens[tipo] ?? 0) > 0
  )

  return (
    // content-visibility deixa o navegador pular o desenho das linhas fora da tela: a lista de centenas de contas continua leve.
    <li
      data-conta-id={conta.id}
      className={cn(
        "surface p-3 [contain-intrinsic-size:auto_132px] [content-visibility:auto] sm:p-4",
        conta.decisao === "ignorar" && "opacity-70"
      )}
    >
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-5">
        <div className="flex min-w-0 gap-3">
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full border bg-accent text-sm font-semibold text-brand-soft"
          >
            {iniciais(conta.nome, conta.usuario)}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="max-w-full truncate font-medium">
                {conta.nome ?? conta.usuario}
              </span>
              {conta.verificada && (
                <BadgeCheck
                  role="img"
                  aria-label={t("gosto.conta.verificada")}
                  className="size-4 shrink-0 text-brand-soft"
                />
              )}
              {conta.empresa && (
                <Building2
                  role="img"
                  aria-label={t("gosto.conta.empresa")}
                  className="size-4 shrink-0 text-muted-foreground"
                />
              )}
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
            </div>
            {(contagens.length > 0 ||
              conta.pessoalPct !== null ||
              acompanhada) && (
              <ul className="flex flex-wrap items-center gap-1.5">
                {contagens.map((tipo) => (
                  <li
                    key={tipo}
                    className="rounded-full border bg-accent/40 px-2 py-0.5 text-xs text-muted-foreground tabular-nums"
                  >
                    {textoDaContagem(tipo, conta.contagens[tipo]!)}
                  </li>
                ))}
                {conta.pessoalPct !== null && (
                  <li className="rounded-full border border-brand-soft/40 px-2 py-0.5 text-xs text-foreground tabular-nums">
                    {t("gosto.conta.pessoal", { pct: conta.pessoalPct })}
                  </li>
                )}
                {acompanhada && (
                  <li>
                    <SeloAcompanhando conta={conta} />
                  </li>
                )}
              </ul>
            )}
            <SituacaoDaDecisao conta={conta} />
          </div>
        </div>
        {/* No celular os cinco botões de 44 px já ocupam quase a linha toda: quando não cabem ao lado dos seguidores, descem para a linha de baixo. */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-nowrap sm:justify-end">
          <div
            className="min-w-0 text-left sm:text-right"
            title={
              naoEncontrada ? t("gosto.conta.naoEncontradaDica") : undefined
            }
          >
            <p className="text-lg leading-tight font-semibold tabular-nums">
              {fmtSeguidores(conta.seguidores)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {naoEncontrada
                ? t("gosto.conta.naoEncontrada")
                : t("gosto.conta.seguidores")}
            </p>
          </div>
          <div className="ml-auto inline-flex shrink-0 items-center gap-3">
            <button
              type="button"
              data-ver-conteudos
              aria-haspopup="dialog"
              title={t("gosto.itens.dica")}
              aria-label={t("gosto.itens.botaoConta", {
                usuario: conta.usuario,
              })}
              onClick={(e) => aoVerConteudos(conta, e.currentTarget)}
              className="grid size-8 shrink-0 place-items-center rounded-lg border text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:size-11"
            >
              <ListVideo className="size-4" aria-hidden />
            </button>
            <ControleDeDecisao conta={conta} aoDecidir={aoDecidir} />
            {acompanhada ? (
              // Mesmo tamanho do botão: os botões de decisão ficam alinhados de uma linha para a outra.
              <span aria-hidden className="size-8 shrink-0 max-sm:size-11" />
            ) : (
              <BotaoDeAcompanhar
                conta={conta}
                enviando={enviando}
                aoAcompanhar={aoAcompanhar}
              />
            )}
          </div>
        </div>
      </div>
    </li>
  )
})
