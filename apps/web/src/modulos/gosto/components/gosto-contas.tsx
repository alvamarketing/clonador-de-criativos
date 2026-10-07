import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useQueryClient } from "@tanstack/react-query"
import {
  CheckCheck,
  CircleCheck,
  Info,
  ListVideo,
  LoaderCircle,
  Search,
  SearchX,
  UserPlus,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { destinosDoAcompanhar, emEnvio, linhaEmEnvio } from "../lib/acompanhar"
import { chavesDoGosto } from "../lib/chaves"
import {
  ATRASO_DA_BUSCA_MS,
  comDecisao,
  contaDoPainel,
  filtrarContas,
  FILTROS,
  idDoProximoFoco,
  modoDaLista,
  numerosDaLista,
  ORDEM_PADRAO,
  ORDENS,
  ordenarContas,
  type FiltroDeClasse,
  type OrdemDasContas,
} from "../lib/contas"
import { fmtInteiro } from "../lib/formato"
import { algoRodando } from "../lib/passos"
import {
  useAceitarSugestoes,
  useAcompanhar,
  useAcompanharEmEnvio,
  useContasDoServidor,
  useContasTodas,
  useDecidir,
} from "../lib/queries"
import { nomeDaClasse } from "../lib/rotulos"
import type {
  Classe,
  ContaGosto,
  EstadoGosto,
  RespostaDeAcompanhar,
} from "../lib/types"
import { AcompanharInteresse, ResultadoDoAcompanhar } from "./gosto-acompanhar"
import { ChipsDeEscolha } from "./gosto-chips"
import { ICONE_DA_CLASSE, LinhaDaConta } from "./gosto-conta-linha"
import { PainelDosConteudos } from "./gosto-conteudos"

const CLASSES: readonly Classe[] = ["interesse", "relacao", "ignorar"]

/** O painel "Ver os conteúdos": a conta que ele mostra e se está aberto. A conta fica guardada com o painel fechando, para a animação de saída ainda a mostrar. */
interface PainelAberto {
  conta: ContaGosto
  aberto: boolean
}

/** Valor que só acompanha o original depois de `ms` sem mudar: a busca no servidor espera a pessoa parar de digitar. */
function useAtraso<T>(valor: T, ms: number): T {
  const [atrasado, setAtrasado] = useState(valor)
  useEffect(() => {
    const espera = setTimeout(() => setAtrasado(valor), ms)
    return () => clearTimeout(espera)
  }, [valor, ms])
  return atrasado
}

/** A legenda dos ícones da linha (ver os conteúdos, os três de decisão e o de acompanhar), sempre à vista: no celular não há dica de mouse, e assim os botões só de ícone se explicam. */
function Legenda() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
      {CLASSES.map((classe) => {
        const Icone = ICONE_DA_CLASSE[classe]
        return (
          <li key={classe} className="flex items-start gap-1.5">
            <Icone
              className="mt-0.5 size-3.5 shrink-0 text-foreground"
              aria-hidden
            />
            <span>
              <b className="font-medium text-foreground">
                {nomeDaClasse(classe)}
              </b>
              {": "}
              {t(`gosto.legenda.${classe}`)}
            </span>
          </li>
        )
      })}
      <li className="flex items-start gap-1.5">
        <ListVideo
          className="mt-0.5 size-3.5 shrink-0 text-foreground"
          aria-hidden
        />
        <span>
          <b className="font-medium text-foreground">
            {t("gosto.itens.nome")}
          </b>
          {": "}
          {t("gosto.itens.explica")}
        </span>
      </li>
      <li className="flex items-start gap-1.5">
        <UserPlus
          className="mt-0.5 size-3.5 shrink-0 text-foreground"
          aria-hidden
        />
        <span>
          <b className="font-medium text-foreground">
            {t("gosto.acompanhar.nome")}
          </b>
          {": "}
          {t("gosto.acompanhar.explica", destinosDoAcompanhar())}
        </span>
      </li>
    </ul>
  )
}

/**
 * "Aceitar sugestões (N)": vira decisão da pessoa o que o app sugeriu nas contas ainda sem decisão. Pede a confirmação aqui mesmo,
 * porque a sugestão nunca decide sozinha. O foco vai para o painel ao abrir e volta ao botão ao cancelar. O N vem do chamador
 * (da lista, ou do resumo do estado quando a lista não é o todo), e o que foi feito de verdade (`alteradas`) volta pelo `aoAceitar`.
 */
function AceitarSugestoes({
  aceitaveis,
  aoAceitar,
}: {
  aceitaveis: number
  aoAceitar: (alteradas: number) => void
}) {
  const [confirmando, setConfirmando] = useState(false)
  const aceitar = useAceitarSugestoes()
  const painel = useRef<HTMLDivElement>(null)
  const gatilho = useRef<HTMLButtonElement>(null)
  const abriu = useRef(false)

  useEffect(() => {
    if (confirmando) {
      abriu.current = true
      painel.current?.focus()
    } else if (abriu.current) {
      abriu.current = false
      gatilho.current?.focus()
    }
  }, [confirmando])

  function cancelar() {
    aceitar.reset()
    setConfirmando(false)
  }

  if (!confirmando)
    return aceitaveis > 0 ? (
      <Button
        ref={gatilho}
        type="button"
        variant="outline"
        onClick={() => setConfirmando(true)}
        className="gap-2 max-sm:h-11"
      >
        <CheckCheck className="size-4" aria-hidden />
        {t("gosto.contas.aceitar", { count: aceitaveis })}
      </Button>
    ) : null

  return (
    <div
      ref={painel}
      tabIndex={-1}
      role="group"
      aria-label={t("gosto.contas.aceitarTitulo")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !aceitar.isPending) cancelar()
      }}
      className="basis-full space-y-3 rounded-xl border bg-accent/40 p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <p className="text-sm leading-relaxed">
        {t("gosto.contas.aceitarConfirma", { count: aceitaveis })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={aceitar.isPending}
          onClick={() =>
            aceitar.mutate(undefined, {
              onSuccess: (r) => {
                setConfirmando(false)
                aoAceitar(r.alteradas)
              },
            })
          }
          className="gap-2 max-sm:h-11"
        >
          {aceitar.isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <CheckCheck className="size-4" aria-hidden />
          )}
          {t("gosto.contas.aceitarBotao")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={aceitar.isPending}
          onClick={cancelar}
          className="max-sm:h-11"
        >
          {t("gosto.contas.aceitarCancelar")}
        </Button>
      </div>
      {aceitar.error && (
        <p role="alert" className="text-sm text-destructive">
          {aceitar.error.message}
        </p>
      )}
    </div>
  )
}

/**
 * A aba Contas: as contas do arquivo, com filtro por classe (chips com contagem), busca, ordem e a decisão em cada linha.
 * Até o limite do servidor, a lista vem inteira e o filtro, a busca e a ordem acontecem aqui, sem nova chamada. Com mais contas do que isso,
 * a lista carregada não é o todo: filtro, busca (com espera de 300 ms) e ordem vão ao servidor, e os números dos chips e do botão
 * vêm do resumo do estado. A decisão entra na hora e volta se o servidor recusar.
 * `ativa` diz se a aba está à vista: escondida, ela não busca a lista de tempos em tempos.
 */
export function ContasAba({
  estado,
  ativa,
}: {
  estado: EstadoGosto
  ativa: boolean
}) {
  const cliente = useQueryClient()
  const decidir = useDecidir()
  const acompanhar = useAcompanhar()
  const [filtro, setFiltro] = useState<FiltroDeClasse>("todas")
  const [ordem, setOrdem] = useState<OrdemDasContas>(ORDEM_PADRAO)
  const [busca, setBusca] = useState("")
  const [aceitou, setAceitou] = useState<number | null>(null)
  const [enviou, setEnviou] = useState<RespostaDeAcompanhar | null>(null)
  // O painel "Ver os conteúdos": a última conta aberta continua guardada enquanto ele fecha (a animação ainda a mostra).
  const [painel, setPainel] = useState<PainelAberto | null>(null)
  const gatilhoDoPainel = useRef<HTMLElement | null>(null)
  const buscaAdiada = useDeferredValue(busca)
  const buscaDoServidor = useAtraso(busca.trim(), ATRASO_DA_BUSCA_MS)

  const atualizarSozinha = ativa && algoRodando(estado)
  // A lista inteira só é pedida quando o resumo diz que ela cabe numa resposta; a resposta confirma (ou desmente) com o `total`.
  const cabeNaResposta = modoDaLista(estado.resumo.contas, null) === "cliente"
  const todas = useContasTodas(cabeNaResposta, atualizarSozinha)
  const modo = modoDaLista(
    todas.data?.total ?? estado.resumo.contas,
    todas.data?.contas.length ?? null
  )
  const servidor = useContasDoServidor(
    { filtro, busca: buscaDoServidor, ordem },
    modo === "servidor",
    atualizarSozinha
  )
  const consulta = modo === "servidor" ? servidor : todas
  const resposta = consulta.data

  const contasCarregadas = todas.data?.contas
  const numeros = useMemo(
    () => numerosDaLista(modo, contasCarregadas ?? [], estado.resumo),
    [modo, contasCarregadas, estado.resumo]
  )
  const visiveis = useMemo(
    () =>
      modo === "servidor"
        ? (servidor.data?.contas ?? [])
        : ordenarContas(
            filtrarContas(contasCarregadas ?? [], filtro, buscaAdiada),
            ordem
          ),
    [modo, servidor.data, contasCarregadas, filtro, buscaAdiada, ordem]
  )

  // A conta do painel, na versão que a lista mostra agora (a decisão feita no painel e na linha vale nos dois), ou a última que se viu.
  const contaAberta = useMemo(() => {
    if (!painel) return null
    const listas =
      modo === "servidor"
        ? [servidor.data?.contas, contasCarregadas]
        : [contasCarregadas, servidor.data?.contas]
    return contaDoPainel(listas, painel.conta)
  }, [painel, modo, servidor.data, contasCarregadas])

  // O que está a caminho, de qualquer controle da tela: só as linhas envolvidas ficam com o botão desligado (as outras não se redesenham).
  const pedidosEmEnvio = useAcompanharEmEnvio()
  const envio = useMemo(() => emEnvio(pedidosEmEnvio), [pedidosEmEnvio])

  // Voltar para a aba: a lista pode ter mudado enquanto ela estava escondida.
  const jaEstevaAtiva = useRef(ativa)
  useEffect(() => {
    if (ativa && !jaEstevaAtiva.current)
      void cliente.invalidateQueries({ queryKey: chavesDoGosto.contas() })
    jaEstevaAtiva.current = ativa
  }, [ativa, cliente])

  // Foco: decidir uma conta pode tirá-la da lista (o filtro não a mostra mais). O foco não pode cair no vazio: vai para a próxima linha.
  const raiz = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const idsAnteriores = useRef<string[]>([])
  const decididaId = useRef<string | null>(null)
  useEffect(() => {
    const ids = visiveis.map((c) => c.id)
    const id = decididaId.current
    if (id && !ids.includes(id)) {
      decididaId.current = null
      const foco = document.activeElement
      if (!foco || foco === document.body || !document.contains(foco)) {
        const proximo = idDoProximoFoco(idsAnteriores.current, ids, id)
        const botao = proximo
          ? lista.current?.querySelector<HTMLElement>(
              `[data-conta-id="${CSS.escape(proximo)}"] [data-decisao]`
            )
          : null
        ;(botao ?? raiz.current)?.focus()
      }
    }
    idsAnteriores.current = ids
  }, [visiveis])

  // Depois de aceitar as sugestões, o botão some: o foco vai para o aviso do que foi feito.
  const avisoDoAceitar = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (aceitou !== null) avisoDoAceitar.current?.focus()
  }, [aceitou])

  const { mutate: decidirConta, reset: limparErro } = decidir
  const aoDecidir = useCallback(
    (conta: ContaGosto, decisao: Classe | null) => {
      limparErro()
      setAceitou(null)
      setEnviou(null)
      decididaId.current = conta.id
      // O painel aberto mostra a decisão na hora, mesmo que o filtro ativo tire a conta da lista (a lista é a primeira fonte dele).
      const noPainel = (c: Classe | null) => (p: PainelAberto | null) =>
        p && p.conta.id === conta.id
          ? { ...p, conta: comDecisao(p.conta, c) }
          : p
      setPainel(noPainel(decisao))
      decidirConta(
        { id: conta.id, decisao, anterior: conta.decisao },
        { onError: () => setPainel(noPainel(conta.decisao)) }
      )
    },
    [decidirConta, limparErro]
  )

  const aoVerConteudos = useCallback((conta: ContaGosto, botao: HTMLElement) => {
    gatilhoDoPainel.current = botao
    setPainel({ conta, aberto: true })
  }, [])
  const aoFecharPainel = useCallback(
    () => setPainel((p) => p && { ...p, aberto: false }),
    []
  )
  // O foco volta ao botão da linha. Se a linha saiu da lista enquanto o painel estava aberto (a decisão a tirou do filtro), vai para a aba.
  const voltarFocoDoPainel = useCallback(() => {
    const botao = gatilhoDoPainel.current
    if (botao && document.contains(botao)) botao.focus()
    else raiz.current?.focus()
  }, [])

  const { mutate: acompanharConta, reset: limparErroDeAcompanhar } = acompanhar
  const aoAcompanhar = useCallback(
    (conta: ContaGosto) => {
      limparErroDeAcompanhar()
      setEnviou(null)
      acompanharConta({ ids: [conta.id] })
    },
    [acompanharConta, limparErroDeAcompanhar]
  )

  if (consulta.isLoading || (!resposta && !consulta.isError))
    return (
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28 w-full rounded-xl" />
        ))}
      </div>
    )
  if (consulta.error && !resposta)
    return (
      <ErroDeCarga
        erro={consulta.error}
        aoTentar={() => void consulta.refetch()}
      />
    )

  const truncada = resposta ? resposta.total > resposta.contas.length : false

  return (
    <div
      ref={raiz}
      tabIndex={-1}
      className="space-y-4 outline-none"
      aria-busy={consulta.isPlaceholderData}
    >
      <div className="space-y-3">
        <ChipsDeEscolha
          rotulo={t("gosto.contas.filtro")}
          valor={filtro}
          aoMudar={setFiltro}
          opcoes={FILTROS.map((f) => ({
            valor: f,
            texto: t(`gosto.filtro.${f}`),
            contagem: numeros.chips[f],
            dica:
              f === "sem_decisao"
                ? t("gosto.filtro.sem_decisaoDica")
                : undefined,
          }))}
        />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 basis-56">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={t("gosto.contas.buscar")}
              aria-label={t("gosto.contas.buscar")}
              className="pl-8 max-sm:h-11"
            />
          </div>
          <Select
            value={ordem}
            onValueChange={(v) => setOrdem(v as OrdemDasContas)}
          >
            <SelectTrigger
              aria-label={t("gosto.contas.ordem")}
              className="min-w-44 max-sm:h-11! max-sm:flex-1"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORDENS.map((o) => (
                <SelectItem key={o} value={o} className="max-sm:min-h-11">
                  {t(`gosto.ordem.${o}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <AceitarSugestoes
            aceitaveis={numeros.aceitaveis}
            aoAceitar={(n) => {
              setEnviou(null)
              setAceitou(n)
            }}
          />
          <AcompanharInteresse
            pendentes={estado.resumo.interesseSemAcompanhar}
            aoAbrir={() => {
              setAceitou(null)
              setEnviou(null)
            }}
            aoEnviar={(r) => {
              setAceitou(null)
              setEnviou(r)
            }}
          />
        </div>
        {aceitou !== null && (
          <p
            ref={avisoDoAceitar}
            tabIndex={-1}
            role="status"
            className="flex items-center gap-1.5 text-sm text-ok outline-none"
          >
            <CircleCheck className="size-4 shrink-0" aria-hidden />
            {t("gosto.contas.aceitou", { count: aceitou })}
          </p>
        )}
        {enviou && <ResultadoDoAcompanhar resposta={enviou} />}
        <Legenda />
      </div>

      {truncada && resposta && (
        <Aviso icone={<Info className="size-4" />}>
          {t("gosto.contas.truncada", {
            mostradas: fmtInteiro(resposta.contas.length),
            total: fmtInteiro(resposta.total),
          })}
        </Aviso>
      )}
      {decidir.error && (
        <p role="alert" className="text-sm text-destructive">
          {t("gosto.contas.erroDecidir", { motivo: decidir.error.message })}
        </p>
      )}
      {acompanhar.error && (
        <p role="alert" className="text-sm text-destructive">
          {t("gosto.acompanhar.erro", { motivo: acompanhar.error.message })}
        </p>
      )}

      {visiveis.length === 0 ? (
        <EmptyState
          icone={<SearchX className="size-5" />}
          titulo={t("gosto.contas.vazioTitulo")}
          texto={t("gosto.contas.vazioTexto")}
        />
      ) : (
        <>
          <p className="text-xs text-muted-foreground" role="status">
            {t("gosto.contas.mostrando", { count: visiveis.length })}
          </p>
          <ul
            ref={lista}
            className={cn(
              "space-y-2 transition-opacity",
              consulta.isPlaceholderData && "opacity-60"
            )}
          >
            {visiveis.map((c) => (
              <LinhaDaConta
                key={c.id}
                conta={c}
                aoDecidir={aoDecidir}
                aoAcompanhar={aoAcompanhar}
                aoVerConteudos={aoVerConteudos}
                enviando={linhaEmEnvio(c, envio)}
              />
            ))}
          </ul>
        </>
      )}
      <PainelDosConteudos
        conta={contaAberta}
        aberto={painel?.aberto ?? false}
        aoFechar={aoFecharPainel}
        aoDecidir={aoDecidir}
        aoVoltarFoco={voltarFocoDoPainel}
      />
    </div>
  )
}
