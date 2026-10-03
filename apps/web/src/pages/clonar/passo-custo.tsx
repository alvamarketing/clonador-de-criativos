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
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"
import { fmtCusto, fmtUsd } from "@/lib/analise"
import { GERADORES_ESCONDIDOS } from "@/lib/escondidos"
import type { Clone } from "@/lib/types"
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
    queryFn: () => api.geradores(),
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
    queryFn: () => api.estimativaClone(clone.id),
  })

  const mudar = useMutation({
    mutationFn: (d: {
      gerador?: string
      qualidade?: string
      proporcao?: string
    }) => api.editarClone(clone.id, d),
    onSuccess: (c) => {
      setAutorizo(false)
      setErro(null)
      cliente.setQueryData(["clone", clone.id], c)
    },
    onError: (e) => setErro(e.message),
  })
  const gerar = useMutation({
    mutationFn: () => api.gerarClone(clone.id, estimativa.data!.total),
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
            <p className="eyebrow">Gerador de imagem</p>
            <div
              role="radiogroup"
              aria-label="Gerador de imagem"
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
                        ? "Gasta créditos que você já tem"
                        : "Cobra em dólar, na conta do Google"
                      : "Falta configurar"}
                  </span>
                </label>
              ))}
            </div>
            {visiveis.some((g) => !g.situacao.configurado) && (
              <p className="text-xs text-muted-foreground">
                Para usar outro gerador,{" "}
                <Link to="/config" className="underline underline-offset-4">
                  cole a chave em Configurações
                </Link>
                .
              </p>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="eyebrow">Qualidade</p>
          <div
            role="radiogroup"
            aria-label="Qualidade"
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
                      sugerido
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs text-brand-soft">
                  {fmtCusto(n.custoPorImagem, atual.unidade)} por imagem
                </span>
                <span className="text-xs text-muted-foreground">
                  {n.descricao}
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="eyebrow">Proporção</p>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Proporção"
          >
            {geradores.data?.proporcoes.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={clone.proporcao === p}
                onClick={() => mudar.mutate({ proporcao: p })}
                className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition-colors aria-pressed:border-transparent aria-pressed:bg-brand/15 aria-pressed:text-brand-soft"
              >
                {p}
                {p === "4:5" ? " · padrão do Instagram" : ""}
              </button>
            ))}
          </div>
        </div>

        <Aviso icone={<Info className="size-4" />}>
          {clone.gerador === "izi"
            ? "O preço é o de hoje no izi e é recotado na hora de gerar. Se subir acima do que você autoriza, nada é gerado nem cobrado."
            : "Os preços são os do OpenRouter para imagem de 1K. O valor que ele realmente cobrou aparece em cada imagem pronta. A imagem original não é enviada ao gerador."}
        </Aviso>
      </div>

      <div className="space-y-4">
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Imagens</dt>
          <dd className="text-right tabular-nums">
            {e ? `${e.imagens} lâmina${e.imagens === 1 ? "" : "s"}` : "..."}
          </dd>
          <dt className="text-muted-foreground">Custo por imagem</dt>
          <dd className="text-right tabular-nums">
            {e ? fmtCusto(e.custoPorImagem, unidade) : "..."}
          </dd>
          <dt className="col-span-1 border-t pt-2 font-medium">
            Total desta geração
          </dt>
          <dd className="border-t pt-2 text-right font-medium tabular-nums">
            {e ? fmtCusto(e.total, unidade) : "..."}
          </dd>
        </dl>

        {e && unidade === "usd" && (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">
              Limite do dia:{" "}
              {fmtUsd(Math.min(e.hojeUsd + e.total, e.orcamentoUsdDia))} de{" "}
              {fmtUsd(e.orcamentoUsdDia)} (hoje já foram {fmtUsd(e.hojeUsd)})
            </p>
            <div
              className="flex h-2 overflow-hidden rounded-full bg-accent"
              role="img"
              aria-label="Uso do limite do dia"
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
            Seu saldo no izi: {fmtCusto(e.izi.disponivel, "creditos")}.
            {e.izi.limiteDia != null &&
              ` Limite do dia da chave: ${fmtCusto(e.izi.limiteDia, "creditos")}.`}
            {e.izi.limitePorExecucao != null &&
              ` Limite por execução: ${fmtCusto(e.izi.limitePorExecucao, "creditos")}.`}
          </p>
        )}

        {semConfig && e && (
          <Aviso icone={<KeyRound className="size-4" />} tom="perigo">
            <b className="font-medium">{e.situacao.motivo}</b>{" "}
            <Link to="/config" className="underline underline-offset-4">
              Abrir Configurações
            </Link>
            .
          </Aviso>
        )}
        {pendencia && e && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            Preencha o que está marcado como [PREENCHER] na lâmina{" "}
            {e.pendentes.join(", ")}.
          </Aviso>
        )}
        {estouraDia && e && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            <b className="font-medium">
              Passa do limite do dia em{" "}
              {fmtUsd(e.hojeUsd + e.total - e.orcamentoUsdDia)}.
            </b>{" "}
            Tire lâminas, escolha um nível mais barato ou aumente o limite
            (ORCAMENTO_USD_DIA).
          </Aviso>
        )}
        {faltaSaldo && e?.izi && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            <b className="font-medium">
              Faltam {fmtCusto(e.total - e.izi.disponivel, "creditos")} no izi.
            </b>{" "}
            Tire lâminas ou escolha um nível mais barato.
          </Aviso>
        )}
        {passaDaExecucao && e?.izi && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            A chave do izi limita cada execução a{" "}
            {fmtCusto(e.izi.limitePorExecucao!, "creditos")}, e esta imagem
            custa {fmtCusto(e.custoPorImagem, "creditos")}. Aumente o limite da
            chave no izi (Conta, Conectar agentes).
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
            Autorizo gastar até {e ? fmtCusto(e.total, unidade) : "..."}{" "}
            {e ? (unidade === "creditos" ? "do izi" : "no OpenRouter") : ""}{" "}
            nesta geração.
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
          Autorizar e gerar · {e ? fmtCusto(e.total, unidade) : "..."}
        </Button>
        {!bloqueado && !autorizo && (
          <p className="font-mono text-[11px] text-muted-foreground">
            Marque a autorização para liberar o botão.
          </p>
        )}
        <Button variant="ghost" onClick={aoVoltar} className="gap-2">
          <ArrowLeft className="size-4" />
          Voltar
        </Button>
      </div>
    </div>
  )
}
