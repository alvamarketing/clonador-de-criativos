import { useRef, useState } from "react"
import {
  CircleCheck,
  Info,
  LoaderCircle,
  MoreHorizontal,
  Tags,
  Trash2,
  TriangleAlert,
  Upload,
  Users,
  X,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { estimativaUsavel } from "../lib/custo"
import { dataPorExtenso, textoDoPeriodo } from "../lib/formato"
import {
  algoRodando,
  escopoInicial,
  escoposDeSeguidores,
  faltaClassificar,
  passoPrincipal,
  passosPendentes,
  porcentagemDoProgresso,
  progressoDaClassificacao,
  progressoDeSeguidores,
  trabalhosEmAndamento,
  type LoteDeSeguidores,
  type Trabalho,
} from "../lib/passos"
import {
  useApagarDados,
  useClassificar,
  useEstimativaDeClassificacao,
  useEstimativaDeSeguidores,
  useLerSeguidores,
  useLoteDeSeguidores,
} from "../lib/queries"
import { textoDeContas, textoDeInteracoes } from "../lib/resumo"
import type {
  EscopoSeguidores,
  EstadoGosto,
  RespostaDaImportacao,
} from "../lib/types"
import { ChipsDeEscolha } from "./gosto-chips"
import { PassoComCusto } from "./gosto-passo"

/** O envio do zip, como a página o conhece: está subindo, o erro (se houve) e o que fazer ao escolher outro arquivo. */
export interface EnvioDoArquivo {
  enviando: boolean
  erro: string | null
  aoFecharErro: () => void
  aoEscolher: (arquivo: File, quantos?: number) => void
  /** O que a última importação trouxe, até a pessoa fechar o aviso. */
  resultado: RespostaDaImportacao | null
  aoFecharResultado: () => void
}

/** Andamento de um trabalho: o que está rodando, quanto já foi e uma barra. Sem contagem verdadeira, só diz que está rodando. */
function Andamento({
  rotulo,
  progresso,
}: {
  rotulo: string
  progresso: { feitos: number; total: number } | null
}) {
  return (
    <div role="status" className="space-y-2">
      <p className="flex items-center gap-2 font-medium">
        <LoaderCircle
          className="size-4 shrink-0 animate-spin text-brand-soft"
          aria-hidden
        />
        {rotulo}
      </p>
      {progresso && (
        <Progress
          value={porcentagemDoProgresso(progresso)}
          aria-label={rotulo}
          className="h-1.5"
        />
      )}
      <p className="text-xs text-muted-foreground">
        {t("gosto.andamento.nota")}
      </p>
    </div>
  )
}

function BlocoDeSeguidores({
  estado,
  principal,
  aoPedir,
}: {
  estado: EstadoGosto
  principal: boolean
  aoPedir: (lote: LoteDeSeguidores) => void
}) {
  const escopos = escoposDeSeguidores(estado.resumo)
  const [escolhido, setEscolhido] = useState<EscopoSeguidores | null>(null)
  // O escolhido vale enquanto ainda faz sentido: depois da leitura, o conjunto de escopos pode mudar.
  const escopo =
    escolhido && escopos.includes(escolhido)
      ? escolhido
      : escopoInicial(estado.resumo)
  const estimativa = useEstimativaDeSeguidores(escopo, true)
  const pedir = useLerSeguidores(aoPedir)
  const quantas =
    estimativaUsavel(estimativa)?.quantidade ??
    (escopo === "recorrentes"
      ? estado.resumo.recorrentesSemSeguidores
      : estado.resumo.semSeguidoresLidos)

  return (
    <PassoComCusto
      titulo={t("gosto.seguidores.titulo", { count: quantas })}
      estimativa={estimativa}
      chave="apify"
      explicacao={t("gosto.seguidores.explicacao")}
      botao={{
        rotulo: t("gosto.seguidores.botao"),
        icone: Users,
        destaque: principal,
        pendente: pedir.isPending,
        aoClicar: () =>
          pedir.mutate({
            escopo,
            // O total do "N de M" é a quantidade que a pessoa viu na estimativa deste escopo.
            quantidade: quantas,
            semAntes: estado.resumo.semSeguidoresLidos,
          }),
      }}
      extras={
        escopos.length > 1 && (
          <ChipsDeEscolha
            rotulo={t("gosto.seguidores.escopo")}
            valor={escopo}
            tamanho="pequeno"
            desabilitado={pedir.isPending}
            aoMudar={setEscolhido}
            opcoes={[
              {
                valor: "recorrentes",
                texto: t("gosto.seguidores.recorrentes"),
                contagem: estado.resumo.recorrentesSemSeguidores,
                dica: t("gosto.seguidores.recorrentesDica"),
              },
              {
                valor: "todas",
                texto: t("gosto.seguidores.todas"),
                contagem: estado.resumo.semSeguidoresLidos,
                dica: t("gosto.seguidores.todasDica"),
              },
            ]}
          />
        )
      }
      erro={pedir.error?.message}
    />
  )
}

function BlocoDeClassificacao({
  estado,
  principal,
}: {
  estado: EstadoGosto
  principal: boolean
}) {
  const estimativa = useEstimativaDeClassificacao(true)
  const pedir = useClassificar()
  const quantos =
    estimativaUsavel(estimativa)?.quantidade ?? faltaClassificar(estado)

  return (
    <PassoComCusto
      titulo={t("gosto.classificar.titulo", { count: quantos })}
      estimativa={estimativa}
      chave="jev"
      explicacao={t("gosto.classificar.explicacao")}
      botao={{
        rotulo: t("gosto.classificar.botao"),
        icone: Tags,
        destaque: principal,
        pendente: pedir.isPending,
        aoClicar: () => pedir.mutate(),
      }}
      erro={pedir.error?.message}
    />
  )
}

/**
 * O menu do arquivo: de que arquivo se trata, subir outro (a importação soma o que é novo ao que já existe, sem perder as decisões) e
 * apagar tudo, com a confirmação na própria faixa. Apagar fica desligado enquanto uma leitura ou classificação roda.
 * `aoFecharFoco` deixa a faixa levar o foco ao painel de apagar, em vez de devolvê-lo ao botão do menu.
 */
function MenuDoArquivo({
  nome,
  importadoEm,
  aoSubirOutro,
  aoApagar,
  aoFecharFoco,
  gatilho,
  desligado,
  rodando,
}: {
  nome: string
  importadoEm: string
  aoSubirOutro: () => void
  aoApagar: () => void
  aoFecharFoco: (e: Event) => void
  gatilho: React.Ref<HTMLButtonElement>
  desligado: boolean
  rodando: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          ref={gatilho}
          type="button"
          variant="ghost"
          size="icon"
          title={t("gosto.menu.opcoes")}
          aria-label={t("gosto.menu.opcoes")}
          disabled={desligado}
          className="shrink-0 max-sm:size-11"
        >
          <MoreHorizontal aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-w-72"
        onCloseAutoFocus={aoFecharFoco}
      >
        <DropdownMenuLabel className="font-normal break-words">
          {t("gosto.faixa.arquivo", {
            nome,
            data: dataPorExtenso(importadoEm),
          })}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={aoSubirOutro} className="max-sm:min-h-11">
          <Upload aria-hidden />
          {t("gosto.menu.subirOutro")}
        </DropdownMenuItem>
        <p className="px-2 pb-1.5 text-xs leading-relaxed text-muted-foreground">
          {t("gosto.menu.subirOutroNota")}
        </p>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={aoApagar}
          disabled={rodando}
          title={rodando ? t("gosto.menu.apagarEspere") : undefined}
          className="text-destructive focus:text-destructive max-sm:min-h-11"
        >
          <Trash2 aria-hidden />
          {t("gosto.menu.apagar")}
        </DropdownMenuItem>
        {rodando && (
          <p className="px-2 pb-1.5 text-xs leading-relaxed text-muted-foreground">
            {t("gosto.menu.apagarEspere")}
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** O aviso do que a última importação trouxe: uma linha, com os itens ignorados numa lista que abre. */
function ResultadoDaImportacao({
  r,
  aoFechar,
}: {
  r: RespostaDaImportacao
  aoFechar: () => void
}) {
  return (
    <div className="flex items-start gap-2 rounded-lg border bg-accent/40 py-2 pr-1 pl-3 text-xs leading-relaxed">
      <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-foreground">
          {t("gosto.importou.resumo", {
            interacoes: textoDeInteracoes(r.itens.total),
            contas: textoDeContas(r.contas.total),
            novasInteracoes: textoDeInteracoes(r.itens.novos),
            novasContas: textoDeContas(r.contas.novas),
          })}
        </p>
        {r.ignorados.length > 0 && (
          <details className="text-muted-foreground">
            <summary className="cursor-pointer rounded underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:-my-3 max-sm:py-3">
              {t("gosto.importou.ignorados", { count: r.ignorados.length })}
            </summary>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              {r.ignorados.map((motivo, i) => (
                <li key={i} className="break-words">
                  {motivo}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        title={t("gosto.importou.fechar")}
        aria-label={t("gosto.importou.fechar")}
        onClick={aoFechar}
        className="shrink-0 max-sm:size-11"
      >
        <X aria-hidden />
      </Button>
    </div>
  )
}

/**
 * A faixa de ação do arquivo, sempre no topo: o resumo do que foi importado, o andamento do que roda, o próximo passo com o custo à vista
 * e o menu com "Subir outro arquivo" e "Apagar meus dados". Um passo de destaque de cada vez, na ordem natural: ler os seguidores, classificar o conteúdo.
 * Gruda no topo, logo abaixo do cabeçalho, enquanto algo roda. Com passo à espera do clique, gruda quando é um só (a partir das telas de 640 px)
 * ou os dois lado a lado (a partir de 1024 px); no celular ela rola com a página, para não tomar a tela.
 */
export function GostoFaixa({
  estado,
  envio,
}: {
  estado: EstadoGosto
  envio: EnvioDoArquivo
}) {
  const arquivo = estado.arquivo!
  const entrada = useRef<HTMLInputElement>(null)
  const [confirmando, setConfirmando] = useState(false)
  const gatilhoDoMenu = useRef<HTMLButtonElement>(null)
  const painelDeApagar = useRef<HTMLDivElement>(null)
  const levarFocoAoPainel = useRef(false)
  const apagar = useApagarDados()
  const [lote, definirLote] = useLoteDeSeguidores(estado.trabalhando.seguidores)

  const andando = trabalhosEmAndamento(estado)
  const pendentes = passosPendentes(estado)
  const principal = passoPrincipal(estado)
  const ocupada = envio.enviando || andando.length > 0
  const passosVisiveis = ocupada ? [] : pendentes
  const periodo = textoDoPeriodo(arquivo.periodoInicio, arquivo.periodoFim)
  const mostra = (p: Trabalho) => passosVisiveis.includes(p)
  const emDia = !ocupada && pendentes.length === 0
  const progressoDosSeguidores = progressoDeSeguidores(
    lote,
    estado.resumo.semSeguidoresLidos
  )
  const progressoDaLeitura = progressoDaClassificacao(estado.classificacao)
  const algoRodandoAgora = algoRodando(estado)

  function pedirApagar() {
    levarFocoAoPainel.current = true
    setConfirmando(true)
  }

  // O menu devolveria o foco ao botão dele; com o painel de apagar aberto, o foco vai para o painel.
  function aoFecharMenu(e: Event) {
    if (!levarFocoAoPainel.current) return
    levarFocoAoPainel.current = false
    e.preventDefault()
    painelDeApagar.current?.focus()
  }

  function manterDados() {
    apagar.reset()
    setConfirmando(false)
    gatilhoDoMenu.current?.focus()
  }

  return (
    <div
      className={cn(
        "surface top-16 z-10 space-y-3 bg-card/95! p-4 shadow-sm backdrop-blur-md sm:p-5",
        ocupada
          ? "sticky"
          : passosVisiveis.length === 1
            ? "sm:sticky"
            : passosVisiveis.length > 1 && "lg:sticky"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 pt-1 font-medium text-balance">
          {t(periodo ? "gosto.faixa.resumo" : "gosto.faixa.resumoSemPeriodo", {
            interacoes: textoDeInteracoes(arquivo.itens),
            contas: textoDeContas(arquivo.contas),
            periodo,
          })}
        </p>
        <MenuDoArquivo
          nome={arquivo.nome}
          importadoEm={arquivo.importadoEm}
          aoSubirOutro={() => entrada.current?.click()}
          aoApagar={pedirApagar}
          aoFecharFoco={aoFecharMenu}
          gatilho={gatilhoDoMenu}
          desligado={envio.enviando || apagar.isPending}
          rodando={algoRodandoAgora}
        />
        <input
          ref={entrada}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          tabIndex={-1}
          aria-hidden
          className="sr-only"
          onChange={(e) => {
            const escolhido = e.target.files?.[0]
            e.target.value = ""
            if (escolhido) envio.aoEscolher(escolhido)
          }}
        />
      </div>

      {envio.enviando && (
        <div role="status" className="flex items-start gap-2 border-t pt-3">
          <LoaderCircle
            className="mt-0.5 size-4 shrink-0 animate-spin text-brand-soft"
            aria-hidden
          />
          <div className="space-y-0.5">
            <p className="font-medium">{t("gosto.importar.lendo")}</p>
            <p className="text-xs text-muted-foreground">
              {t("gosto.importar.lendoNota")}
            </p>
          </div>
        </div>
      )}

      {envio.erro && (
        <Aviso icone={<TriangleAlert className="size-4" />} tom="perigo">
          <div className="flex items-start justify-between gap-3">
            <span role="alert" className="min-w-0 break-words">
              {envio.erro}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title={t("gosto.importou.fechar")}
              aria-label={t("gosto.importou.fechar")}
              onClick={envio.aoFecharErro}
              className="shrink-0 max-sm:size-11"
            >
              <X aria-hidden />
            </Button>
          </div>
        </Aviso>
      )}

      {envio.resultado && !envio.enviando && (
        <ResultadoDaImportacao
          r={envio.resultado}
          aoFechar={envio.aoFecharResultado}
        />
      )}

      {confirmando && (
        <div
          ref={painelDeApagar}
          tabIndex={-1}
          role="group"
          aria-label={t("gosto.apagar.titulo")}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !apagar.isPending) manterDados()
          }}
          className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <p className="text-sm leading-relaxed">{t("gosto.apagar.aviso")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={apagar.isPending || algoRodandoAgora}
              title={
                algoRodandoAgora ? t("gosto.menu.apagarEspere") : undefined
              }
              onClick={() => apagar.mutate()}
              className="gap-2 max-sm:h-11"
            >
              {apagar.isPending ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-4" aria-hidden />
              )}
              {t("gosto.apagar.confirmar")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={apagar.isPending}
              onClick={manterDados}
              className="max-sm:h-11"
            >
              {t("gosto.apagar.manter")}
            </Button>
          </div>
          {apagar.error && (
            <p role="alert" className="text-sm text-destructive">
              {apagar.error.message}
            </p>
          )}
        </div>
      )}

      {estado.trabalhando.seguidores && (
        <div className="border-t pt-3">
          <Andamento
            rotulo={
              progressoDosSeguidores
                ? t("gosto.andamento.seguidores", {
                    feitos: progressoDosSeguidores.feitos,
                    total: progressoDosSeguidores.total,
                  })
                : t("gosto.andamento.seguidoresSemNumero")
            }
            progresso={progressoDosSeguidores}
          />
        </div>
      )}
      {estado.trabalhando.classificacao && (
        <div className="border-t pt-3">
          <Andamento
            rotulo={t("gosto.andamento.classificacao", {
              feitos: progressoDaLeitura.feitos,
              total: progressoDaLeitura.total,
            })}
            progresso={progressoDaLeitura}
          />
        </div>
      )}

      {passosVisiveis.length > 0 && (
        <div
          className={cn(
            "grid gap-4 border-t pt-3",
            passosVisiveis.length > 1 && "lg:grid-cols-2 lg:gap-0 lg:divide-x"
          )}
        >
          {mostra("seguidores") && (
            <div className={cn(mostra("classificacao") && "lg:pr-5")}>
              <BlocoDeSeguidores
                estado={estado}
                principal={principal === "seguidores"}
                aoPedir={definirLote}
              />
            </div>
          )}
          {mostra("classificacao") && (
            <div className={cn(mostra("seguidores") && "lg:pl-5")}>
              <BlocoDeClassificacao
                estado={estado}
                principal={principal === "classificacao"}
              />
            </div>
          )}
        </div>
      )}

      {emDia && (
        <p className="flex items-center gap-2 border-t pt-3 text-sm text-muted-foreground">
          <CircleCheck className="size-4 shrink-0 text-ok" aria-hidden />
          {t("gosto.faixa.emDia")}
        </p>
      )}
    </div>
  )
}
