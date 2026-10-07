import { useEffect, useRef, useState } from "react"
import { Link } from "react-router"
import { CircleCheck, LoaderCircle, UserCheck, UserPlus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  destinosDoAcompanhar,
  dicaDoAcompanhar,
  frasesDoResultado,
  linkDaEtiqueta,
  LIMITE_POR_RODADA,
  LINK_DOS_FAVORITOS,
  rodadaDe,
  situacaoDeAcompanhar,
} from "../lib/acompanhar"
import { useAcompanhar } from "../lib/queries"
import type { ContaGosto, RespostaDeAcompanhar } from "../lib/types"

/**
 * O selo "Acompanhando" de uma conta que já está em Redes sociais. Com a etiqueta pronta, ele é um link para ela em Pessoas e negócios;
 * sem ela (a etiqueta ainda não nasceu), é só o aviso. Nada aqui coleta ou gasta.
 */
export function SeloAcompanhando({ conta }: { conta: ContaGosto }) {
  const situacao = situacaoDeAcompanhar(conta)
  if (situacao === "nao") return null
  const base =
    "inline-flex items-center gap-1 rounded-full border border-ok/40 px-2 py-0.5 text-xs text-foreground"
  const conteudo = (
    <>
      <UserCheck className="size-3 shrink-0 text-ok" aria-hidden />
      {t("gosto.acompanhar.selo")}
    </>
  )
  if (situacao === "sem_etiqueta")
    return (
      <span
        title={t("gosto.acompanhar.seloSemEtiqueta", destinosDoAcompanhar())}
        className={base}
      >
        {conteudo}
      </span>
    )
  const dica = t("gosto.acompanhar.seloDica", {
    nome: conta.nome ?? `@${conta.usuario}`,
    ...destinosDoAcompanhar(),
  })
  return (
    <Link
      to={linkDaEtiqueta(conta.etiquetaId!)}
      title={dica}
      aria-label={`${t("gosto.acompanhar.selo")}: ${dica}`}
      // A área de toque cresce para o celular sem mudar o tamanho do selo.
      className={cn(
        base,
        "relative outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring max-sm:after:absolute max-sm:after:-inset-x-1 max-sm:after:-inset-y-3 max-sm:after:content-['']"
      )}
    >
      {conteudo}
    </Link>
  )
}

/**
 * O botão só de ícone de uma conta que ainda não é acompanhada: manda para Pessoas e negócios e Redes sociais, sem coletar nem gastar.
 * Desligado enquanto envia. A dica fica no `title` e, sempre à vista, na legenda da lista.
 */
export function BotaoDeAcompanhar({
  conta,
  enviando,
  aoAcompanhar,
}: {
  conta: ContaGosto
  enviando: boolean
  aoAcompanhar: (conta: ContaGosto) => void
}) {
  return (
    <button
      type="button"
      data-acompanhar
      disabled={enviando}
      aria-busy={enviando}
      title={dicaDoAcompanhar()}
      aria-label={t("gosto.acompanhar.botaoConta", { usuario: conta.usuario })}
      onClick={() => aoAcompanhar(conta)}
      className="grid size-8 shrink-0 place-items-center rounded-lg border text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-60 max-sm:size-11"
    >
      {enviando ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        <UserPlus className="size-4" aria-hidden />
      )}
    </button>
  )
}

/** O que a pessoa lê depois de mandar várias contas: quantas foram, o que já estava lá, o que ficou para outra rodada, e o caminho para vê-las. */
export function ResultadoDoAcompanhar({
  resposta,
}: {
  resposta: RespostaDeAcompanhar
}) {
  const { principal, extras } = frasesDoResultado(resposta)
  const aviso = useRef<HTMLParagraphElement>(null)
  // O botão que a pessoa clicou pode ter sumido (era a última rodada): o foco vai para o aviso.
  useEffect(() => {
    aviso.current?.focus()
  }, [])
  return (
    <p
      ref={aviso}
      tabIndex={-1}
      role="status"
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ok outline-none"
    >
      <CircleCheck className="size-4 shrink-0" aria-hidden />
      <span>{[principal, ...extras].join(" ")}</span>
      {resposta.criados > 0 && (
        <Link
          to={LINK_DOS_FAVORITOS}
          className="rounded text-brand-soft underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:-my-3 max-sm:py-3"
        >
          {t("gosto.acompanhar.ver", destinosDoAcompanhar())}
        </Link>
      )}
    </p>
  )
}

/**
 * "Acompanhar as N de Interesse": cria um acompanhado para cada conta de Interesse que ainda não está em Redes sociais. Pede a confirmação
 * aqui mesmo, com o que isso faz (e o que não faz: não coleta e não gasta). O N vem do resumo do servidor, que conta sobre todas as contas.
 * O foco vai para o painel ao abrir e volta ao botão ao cancelar.
 */
export function AcompanharInteresse({
  pendentes,
  aoEnviar,
  aoAbrir,
}: {
  pendentes: number
  aoEnviar: (resposta: RespostaDeAcompanhar) => void
  aoAbrir: () => void
}) {
  const [confirmando, setConfirmando] = useState(false)
  const acompanhar = useAcompanhar()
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
    acompanhar.reset()
    setConfirmando(false)
  }

  if (!confirmando)
    return pendentes > 0 ? (
      <Button
        ref={gatilho}
        type="button"
        variant="outline"
        onClick={() => {
          aoAbrir()
          setConfirmando(true)
        }}
        title={dicaDoAcompanhar()}
        className="gap-2 max-sm:h-11"
      >
        <UserPlus className="size-4" aria-hidden />
        {t("gosto.acompanhar.interesse", { count: pendentes })}
      </Button>
    ) : null

  const rodada = rodadaDe(pendentes)
  return (
    <div
      ref={painel}
      tabIndex={-1}
      role="group"
      aria-label={t("gosto.acompanhar.titulo")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !acompanhar.isPending) cancelar()
      }}
      className="basis-full space-y-3 rounded-xl border bg-accent/40 p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <p className="text-sm leading-relaxed">
        {t("gosto.acompanhar.confirma", {
          count: rodada.agora,
          ...destinosDoAcompanhar(),
          atualizar: t("pesquisa.atualizar.botaoConta"),
        })}
        {rodada.depois > 0 &&
          ` ${t("gosto.acompanhar.confirmaRodadas", { max: LIMITE_POR_RODADA, depois: rodada.depois })}`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={acompanhar.isPending || rodada.agora === 0}
          onClick={() =>
            acompanhar.mutate(
              { classe: "interesse" },
              {
                onSuccess: (resposta) => {
                  setConfirmando(false)
                  aoEnviar(resposta)
                },
              }
            )
          }
          className="gap-2 max-sm:h-11"
        >
          {acompanhar.isPending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <UserPlus className="size-4" aria-hidden />
          )}
          {t("gosto.acompanhar.confirmar")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={acompanhar.isPending}
          onClick={cancelar}
          className="max-sm:h-11"
        >
          {t("gosto.acompanhar.cancelar")}
        </Button>
      </div>
      {acompanhar.error && (
        <p role="alert" className="text-sm text-destructive">
          {t("gosto.acompanhar.erro", { motivo: acompanhar.error.message })}
        </p>
      )}
    </div>
  )
}
