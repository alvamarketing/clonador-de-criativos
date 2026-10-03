import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  Check,
  Download,
  LoaderCircle,
  RefreshCw,
  SplitSquareHorizontal,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { fmtCusto } from "@/lib/analise"
import { t } from "@/lib/i18n"
import type { Clone } from "@/modulos/criacao/lib/types"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { cn } from "@/lib/utils"
import { urlDaLamina } from "./passo-referencia"

/** Chaves dos itens da conferência de fidelidade: quem desenha traduz na hora. */
const CONFERENCIAS = [
  "criacao.resultado.conferenciaLayout",
  "criacao.resultado.conferenciaTipografia",
  "criacao.resultado.conferenciaMudancas",
]

export function PassoResultado({
  clone,
  pub,
  aoVoltarAoCusto,
}: {
  clone: Clone
  pub: Publicacao
  aoVoltarAoCusto: () => void
}) {
  const cliente = useQueryClient()
  const [comparar, setComparar] = useState(false)
  const [conferidas, setConferidas] = useState<boolean[]>([false, false, false])
  const [erro, setErro] = useState<string | null>(null)
  const atualizar = () =>
    cliente.invalidateQueries({ queryKey: ["clone", clone.id] })

  const aprovar = useMutation({
    mutationFn: (n: number) => apiCriacao.aprovarImagem(clone.id, n),
    onSuccess: atualizar,
    onError: (e) => setErro(e.message),
  })
  const regerar = useMutation({
    mutationFn: (n: number) => apiCriacao.regerarImagem(clone.id, n),
    onSuccess: atualizar,
    onError: (e) => setErro(e.message),
  })

  const imagens = clone.imagens
  const prontas = imagens.filter((i) => i.status === "pronta").length
  const aprovadas = imagens.filter((i) => i.aprovada).length
  const gasto = imagens.reduce((s, i) => s + i.usd, 0)
  const andando = clone.status === "gerando"

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">
              {andando
                ? t("criacao.resultado.gerando", {
                    prontas,
                    total: imagens.length,
                  })
                : clone.status === "erro"
                  ? t("criacao.resultado.naoTerminou")
                  : t("criacao.resultado.prontas", {
                      prontas,
                      total: imagens.length,
                    })}
            </h2>
            <p className="font-mono text-[11px] text-muted-foreground">
              {t("criacao.resultado.gastos", {
                valor: fmtCusto(gasto, clone.gerador === "izi" ? "creditos" : "usd"),
              })}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            aria-pressed={comparar}
            onClick={() => setComparar(!comparar)}
            className="gap-2"
          >
            <SplitSquareHorizontal className="size-4" />
            {comparar
              ? t("criacao.resultado.esconder")
              : t("criacao.resultado.comparar")}
          </Button>
        </div>

        <div
          className="h-1.5 overflow-hidden rounded-full bg-accent"
          aria-hidden
        >
          <div
            className="h-full bg-brand transition-[width] duration-500"
            style={{
              width: `${imagens.length ? (prontas / imagens.length) * 100 : 0}%`,
            }}
          />
        </div>

        {clone.status === "erro" && clone.erro && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            {clone.erro}
          </Aviso>
        )}
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {imagens.map((img) => {
            const ref = urlDaLamina(pub, img.lamina - 1)
            return (
              <div key={img.id} className="space-y-2">
                <div
                  className={cn(
                    "grid gap-1.5 overflow-hidden rounded-lg",
                    comparar && "grid-cols-2"
                  )}
                >
                  {comparar && ref && (
                    <img
                      src={ref}
                      alt={t("criacao.resultado.altReferencia", { n: img.lamina })}
                      className="aspect-[4/5] w-full rounded-md border object-cover"
                    />
                  )}
                  <div
                    className={cn(
                      "relative aspect-[4/5] overflow-hidden rounded-md border bg-card",
                      img.aprovada && "ring-2 ring-ok"
                    )}
                  >
                    {img.temArquivo && img.status === "pronta" ? (
                      <img
                        src={`/api/clones/${clone.id}/imagens/${img.lamina}?v=${encodeURIComponent(img.atualizadoEm)}`}
                        alt={t("criacao.resultado.altClone", { n: img.lamina })}
                        className="size-full object-cover"
                      />
                    ) : (
                      <div className="grid size-full place-items-center p-2 text-center text-xs text-muted-foreground">
                        {img.status === "falhou" ? (
                          <span className="text-destructive">
                            {t("criacao.resultado.falhou", {
                              erro: img.erro ?? "",
                            })}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5">
                            <LoaderCircle className="size-3.5 animate-spin" />
                            {img.status === "gerando"
                              ? t("criacao.resultado.gerandoImagem")
                              : t("criacao.resultado.naFila")}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {t("criacao.comum.lamina", { n: img.lamina })}
                  </span>
                  <span className="flex gap-1">
                    {img.status === "pronta" ? (
                      <Button asChild variant="outline" size="icon-sm">
                        <a
                          href={`/api/clones/${clone.id}/imagens/${img.lamina}`}
                          download={`lamina-${img.lamina}.png`}
                          aria-label={t("criacao.resultado.baixarN", {
                            n: img.lamina,
                          })}
                          title={t("criacao.resultado.baixar")}
                        >
                          <Download className="size-3.5" />
                        </a>
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="icon-sm"
                        disabled
                        aria-label={t("criacao.resultado.baixarN", {
                          n: img.lamina,
                        })}
                      >
                        <Download className="size-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={
                        andando ||
                        regerar.isPending ||
                        img.status === "gerando" ||
                        img.status === "pendente"
                      }
                      onClick={() => regerar.mutate(img.lamina)}
                      aria-label={t("criacao.resultado.regerarN", {
                        n: img.lamina,
                      })}
                      title={t("criacao.resultado.regerar")}
                    >
                      <RefreshCw className="size-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      disabled={img.status !== "pronta"}
                      aria-pressed={img.aprovada}
                      onClick={() => aprovar.mutate(img.lamina)}
                      aria-label={t("criacao.resultado.aprovarN", {
                        n: img.lamina,
                      })}
                      title={
                        img.aprovada
                          ? t("criacao.resultado.tirarAprovacao")
                          : t("criacao.resultado.aprovar")
                      }
                      className={cn(img.aprovada && "border-ok text-ok")}
                    >
                      <Check className="size-3.5" />
                    </Button>
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <p className="eyebrow">{t("criacao.resultado.antesDeAprovar")}</p>
          <h3 className="mt-1 font-medium">
            {t("criacao.resultado.conferencia")}
          </h3>
        </div>
        {CONFERENCIAS.map((chave, i) => (
          <label
            key={chave}
            className="flex cursor-pointer items-start gap-2.5 text-sm text-muted-foreground"
          >
            <input
              type="checkbox"
              checked={conferidas[i]}
              onChange={(e) =>
                setConferidas(
                  conferidas.map((c, j) => (j === i ? e.target.checked : c))
                )
              }
              className="mt-0.5 size-4 accent-[var(--brand)]"
            />
            {t(chave)}
          </label>
        ))}
        <p className="font-mono text-[11px] text-muted-foreground">
          {t("criacao.resultado.conferidos", {
            n: conferidas.filter(Boolean).length,
          })}
        </p>
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {t("criacao.resultado.alertas")}
        </Aviso>
        {aprovadas > 0 ? (
          <Button asChild className="gap-2">
            <a href={`/api/clones/${clone.id}/baixar`} download>
              <Download className="size-4" />
              {t("criacao.resultado.baixarAprovadasN", { n: aprovadas })}
            </a>
          </Button>
        ) : (
          <Button disabled className="gap-2">
            <Download className="size-4" />
            {t("criacao.resultado.baixarAprovadas")}
          </Button>
        )}
        <Button variant="ghost" onClick={aoVoltarAoCusto} disabled={andando}>
          {t("criacao.resultado.outras")}
        </Button>
      </div>
    </div>
  )
}
