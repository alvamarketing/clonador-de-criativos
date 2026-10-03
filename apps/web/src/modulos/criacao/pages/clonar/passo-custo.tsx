import { useEffect, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowLeft,
  Info,
  KeyRound,
  LoaderCircle,
} from "lucide-react"
import { Link } from "react-router"
import { Aviso } from "@/components/aviso"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { fmtCusto, fmtUsd } from "@/lib/analise"
import { GERADORES_ESCONDIDOS } from "@/lib/escondidos"
import { t } from "@/lib/i18n"
import type { Clone } from "@/modulos/criacao/lib/types"
import { cn } from "@/lib/utils"

export function PassoCusto({
  clone,
  aoVoltar,
  aoGerar,
}: {
  clone: Clone
  aoVoltar: () => void
  aoGerar: () => void
}) {
  const cliente = useQueryClient()
  const [autorizo, setAutorizo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const geradores = useQuery({
    queryKey: ["geradores"],
    queryFn: () => apiCriacao.geradores(),
  })
  const estimativa = useQuery({
    queryKey: [
      "estimativa-clone",
      clone.id,
      clone.gerador,
      clone.qualidade,
      clone.proporcao,
      clone.atualizadoEm,
    ],
    queryFn: () => apiCriacao.estimativaClone(clone.id),
  })

  const mudar = useMutation({
    mutationFn: (d: {
      gerador?: string
      qualidade?: string
      proporcao?: string
    }) => apiCriacao.editarClone(clone.id, d),
    onSuccess: (c) => {
      setAutorizo(false)
      setErro(null)
      cliente.setQueryData(["clone", clone.id], c)
    },
    onError: (e) => setErro(e.message),
  })
  const gerar = useMutation({
    mutationFn: () => apiCriacao.gerarClone(clone.id, estimativa.data!.total),
    onSuccess: async () => {
      await cliente.invalidateQueries({ queryKey: ["clone", clone.id] })
      aoGerar()
    },
    onError: (e) => setErro(e.message),
  })

  // Geradores que a tela mostra. Com um só, não há o que escolher e a escolha some.
  const visiveis =
    geradores.data?.geradores.filter(
      (g) => !GERADORES_ESCONDIDOS.includes(g.id)
    ) ?? []
  const primeiroVisivel = visiveis[0]?.id
  const geradorEscondido = GERADORES_ESCONDIDOS.includes(clone.gerador)
  // Rascunho que ficou com um gerador escondido (o Easy App) passa sozinho para o visível: o nível e o custo se ajustam.
  useEffect(() => {
    if (geradorEscondido && primeiroVisivel && !mudar.isPending)
      mudar.mutate({ gerador: primeiroVisivel })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geradorEscondido, primeiroVisivel])

  const e = estimativa.data
  const atual = geradores.data?.geradores.find((g) => g.id === clone.gerador)
  const unidade = e?.gerador.unidade ?? "usd"
  const estouraDia =
    e && unidade === "usd" ? e.hojeUsd + e.total > e.orcamentoUsdDia : false
  const faltaSaldo = e?.izi ? e.total > e.izi.disponivel : false
  const passaDaExecucao =
    e?.izi?.limitePorExecucao != null &&
    e.custoPorImagem > e.izi.limitePorExecucao
  const semConfig = e ? !e.situacao.configurado : false
  const pendencia = e ? e.pendentes.length > 0 : false
  const bloqueado =
    !e ||
    semConfig ||
    pendencia ||
    estouraDia ||
    faltaSaldo ||
    passaDaExecucao ||
    e.imagens === 0
  const pctHoje =
    e && unidade === "usd"
      ? Math.min(100, (e.hojeUsd / e.orcamentoUsdDia) * 100)
      : 0
  const pctNovo =
    e && unidade === "usd"
      ? Math.min(100 - pctHoje, (e.total / e.orcamentoUsdDia) * 100)
      : 0

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5">
        {visiveis.length > 1 && (
          <div className="space-y-2">
            <p className="eyebrow">{t("criacao.custo.gerador")}</p>
            <div
              role="radiogroup"
              aria-label={t("criacao.custo.gerador")}
              className="grid gap-2.5 sm:grid-cols-2"
            >
              {visiveis.map((g) => (
                <label
                  key={g.id}
                  className={cn(
                    "flex flex-col gap-1 rounded-xl border p-3.5 transition-colors has-[:checked]:border-brand has-[:checked]:bg-brand/10",
                    g.situacao.configurado ? "cursor-pointer" : "opacity-60"
                  )}
                >
                  <input
                    type="radio"
                    name="gerador"
                    value={g.id}
                    checked={clone.gerador === g.id}
                    disabled={!g.situacao.configurado}
                    onChange={() => mudar.mutate({ gerador: g.id })}
                    className="sr-only"
                  />
                  <b className="font-medium">{g.nome}</b>
                  <span className="text-xs text-muted-foreground">
                    {g.situacao.configurado
                      ? g.unidade === "creditos"
                        ? t("criacao.custo.geradorCreditos")
                        : t("criacao.custo.geradorDolar")
                      : t("criacao.custo.geradorFalta")}
                  </span>
                </label>
              ))}
            </div>
            {visiveis.some((g) => !g.situacao.configurado) && (
              <p className="text-xs text-muted-foreground">
                <Trans
                  chave="criacao.custo.outroGerador"
                  componentes={{
                    link: (
                      <Link
                        to="/config"
                        className="underline underline-offset-4"
                      />
                    ),
                  }}
                />
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="eyebrow">{t("criacao.custo.qualidade")}</p>
          <div
            role="radiogroup"
            aria-label={t("criacao.custo.qualidade")}
            className="grid gap-2.5"
          >
            {atual?.niveis.map((n) => (
              <label
                key={n.id}
                className="flex cursor-pointer flex-col gap-1 rounded-xl border p-3.5 transition-colors has-[:checked]:border-brand has-[:checked]:bg-brand/10"
              >
                <input
                  type="radio"
                  name="qualidade"
                  value={n.id}
                  checked={clone.qualidade === n.id}
                  onChange={() => mudar.mutate({ qualidade: n.id })}
                  className="sr-only"
                />
                <span className="flex items-center justify-between gap-2">
                  <b className="font-medium">{n.rotulo}</b>
                  {n.sugerido && (
                    <span className="rounded-full bg-brand/20 px-2 py-0.5 text-[10px] font-medium tracking-wide text-brand-soft uppercase">
                      {t("criacao.custo.sugerido")}
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs text-brand-soft">
                  {t("criacao.custo.porImagem", {
                    valor: fmtCusto(n.custoPorImagem, atual.unidade),
                  })}
                </span>
                <span className="text-xs text-muted-foreground">
                  {n.descricao}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="eyebrow">{t("criacao.custo.proporcao")}</p>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={t("criacao.custo.proporcao")}
          >
            {geradores.data?.proporcoes.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={clone.proporcao === p}
                onClick={() => mudar.mutate({ proporcao: p })}
                className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition-colors aria-pressed:border-transparent aria-pressed:bg-brand/15 aria-pressed:text-brand-soft"
              >
                {p === "4:5"
                  ? t("criacao.custo.proporcaoPadrao", { proporcao: p })
                  : p}
              </button>
            ))}
          </div>
        </div>

        <Aviso icone={<Info className="size-4" />}>
          {clone.gerador === "izi"
            ? t("criacao.custo.avisoIzi")
            : t("criacao.custo.avisoOpenRouter")}
        </Aviso>
      </div>

      <div className="space-y-4">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">{t("criacao.custo.imagens")}</dt>
          <dd className="text-right tabular-nums">
            {e ? t("criacao.custo.laminas", { count: e.imagens }) : "..."}
          </dd>
          <dt className="text-muted-foreground">
            {t("criacao.custo.custoPorImagem")}
          </dt>
          <dd className="text-right tabular-nums">
            {e ? fmtCusto(e.custoPorImagem, unidade) : "..."}
          </dd>
          <dt className="col-span-1 border-t pt-2 font-medium">
            {t("criacao.custo.total")}
          </dt>
          <dd className="border-t pt-2 text-right font-medium tabular-nums">
            {e ? fmtCusto(e.total, unidade) : "..."}
          </dd>
        </dl>

        {e && unidade === "usd" && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">
              {t("criacao.custo.limiteDia", {
                usado: fmtUsd(Math.min(e.hojeUsd + e.total, e.orcamentoUsdDia)),
                limite: fmtUsd(e.orcamentoUsdDia),
                hoje: fmtUsd(e.hojeUsd),
              })}
            </p>
            <div
              className="flex h-2 overflow-hidden rounded-full bg-accent"
              role="img"
              aria-label={t("criacao.custo.usoLimite")}
            >
              <i
                className="block h-full bg-muted-foreground/60"
                style={{ width: `${pctHoje}%` }}
              />
              <i
                className={cn(
                  "block h-full",
                  estouraDia ? "bg-destructive" : "bg-brand"
                )}
                style={{ width: `${estouraDia ? 100 - pctHoje : pctNovo}%` }}
              />
            </div>
          </div>
        )}
        {e?.izi && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("criacao.custo.saldoIzi", {
              valor: fmtCusto(e.izi.disponivel, "creditos"),
            })}
            {e.izi.limiteDia != null &&
              ` ${t("criacao.custo.limiteDiaChave", { valor: fmtCusto(e.izi.limiteDia, "creditos") })}`}
            {e.izi.limitePorExecucao != null &&
              ` ${t("criacao.custo.limiteExecucao", { valor: fmtCusto(e.izi.limitePorExecucao, "creditos") })}`}
          </p>
        )}

        {semConfig && e && (
          <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
            <b className="font-medium">{e.situacao.motivo}</b>{" "}
            <Link to="/config" className="underline underline-offset-4">
              {t("criacao.custo.abrirConfig")}
            </Link>
            .
          </Aviso>
        )}
        {pendencia && e && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            {t("criacao.custo.pendencia", {
              lista: e.pendentes.join(", "),
              count: e.pendentes.length,
            })}
          </Aviso>
        )}
        {estouraDia && e && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            <Trans
              chave="criacao.custo.passaLimite"
              params={{ valor: fmtUsd(e.hojeUsd + e.total - e.orcamentoUsdDia) }}
              componentes={{ b: <b className="font-medium" /> }}
            />
          </Aviso>
        )}
        {faltaSaldo && e?.izi && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            <Trans
              chave="criacao.custo.faltaSaldo"
              params={{
                valor: fmtCusto(e.total - e.izi.disponivel, "creditos"),
              }}
              componentes={{ b: <b className="font-medium" /> }}
            />
          </Aviso>
        )}
        {passaDaExecucao && e?.izi && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            {t("criacao.custo.passaExecucao", {
              limite: fmtCusto(e.izi.limitePorExecucao!, "creditos"),
              custo: fmtCusto(e.custoPorImagem, "creditos"),
            })}
          </Aviso>
        )}

        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={autorizo}
            onChange={(ev) => setAutorizo(ev.target.checked)}
            className="mt-0.5 size-4 accent-[var(--brand)]"
          />
          <span>
            {e
              ? t(
                  unidade === "creditos"
                    ? "criacao.custo.autorizoCreditos"
                    : "criacao.custo.autorizoUsd",
                  { valor: fmtCusto(e.total, unidade) }
                )
              : t("criacao.custo.autorizoPendente")}
          </span>
        </label>
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        <Button
          onClick={() => {
            setErro(null)
            gerar.mutate()
          }}
          disabled={
            bloqueado || !autorizo || gerar.isPending || mudar.isPending
          }
          className="w-full gap-2"
        >
          {gerar.isPending && <LoaderCircle className="size-4 animate-spin" />}
          {t("criacao.custo.autorizarGerar", {
            valor: e ? fmtCusto(e.total, unidade) : "...",
          })}
        </Button>
        {!bloqueado && !autorizo && (
          <p className="font-mono text-[11px] text-muted-foreground">
            {t("criacao.custo.marqueAutorizacao")}
          </p>
        )}
        <Button variant="ghost" onClick={aoVoltar} className="gap-2">
          <ArrowLeft className="size-4" />
          {t("criacao.comum.voltar")}
        </Button>
      </div>
    </div>
  )
}
