import { Fragment, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Info, LoaderCircle, Plus } from "lucide-react"
import { Link } from "react-router"
import { CustoCompacto } from "@/components/custo-compacto"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { redeDe, type Rede } from "@/modulos/pesquisa/lib/redes"

const QUANTIDADES = ["10", "20", "30", "50"]

/** Junta uma rede nova (TikTok, Facebook, YouTube...) ao perfil acompanhado: pede a conta, mostra o custo e só gasta ao confirmar. */
export function AdicionarRedeDialog({
  acompanhadoId,
  rede,
  aoFechar,
}: {
  acompanhadoId: string
  /** A rede a adicionar. Nula = janela fechada. */
  rede: Rede | null
  aoFechar: () => void
}) {
  const [conta, setConta] = useState("")
  const [limite, setLimite] = useState("20")
  const [erro, setErro] = useState<string | null>(null)
  const cliente = useQueryClient()
  const info = rede ? redeDe(rede) : null

  const estimativa = useQuery({
    queryKey: ["estimativa-atualizacao", "rede", rede, limite],
    queryFn: () => apiPesquisa.estimarAtualizacao({ plataforma: rede! }, Number(limite)),
    enabled: rede !== null,
  })

  const adicionar = useMutation({
    mutationFn: () => apiPesquisa.adicionarConta(acompanhadoId, { plataforma: rede!, usuario: conta, limite: Number(limite) }),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["acompanhado"] })
      void cliente.invalidateQueries({ queryKey: ["perfis"] })
      fechar()
    },
    onError: (e) => setErro(e.message),
  })

  function fechar() {
    setConta("")
    setErro(null)
    aoFechar()
  }

  const e = estimativa.data
  const valida = info ? info.limpar(conta) !== null : false
  const faltaChave = e && (!e.chaves.apify || (e.leituraUsd > 0 && !e.chaves.openrouter))

  return (
    <Dialog open={rede !== null} onOpenChange={(v) => !v && fechar()}>
      <DialogContent className="sm:max-w-md">
        {info && (
          <form
            className="space-y-5"
            onSubmit={(ev) => {
              ev.preventDefault()
              setErro(null)
              if (valida) adicionar.mutate()
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("pesquisa.adicionarRede.titulo", { rede: info.nome })}</DialogTitle>
              <DialogDescription>{t("pesquisa.adicionarRede.descricao", { rede: info.nome })}</DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="rede-conta" className="eyebrow">
                  {t("pesquisa.adicionarRede.conta")}
                </label>
                <Input
                  id="rede-conta"
                  value={conta}
                  onChange={(ev) => setConta(ev.target.value)}
                  placeholder={info.exemplo}
                  autoComplete="off"
                  spellCheck={false}
                  autoFocus
                  disabled={adicionar.isPending}
                  aria-invalid={conta.trim() !== "" && !valida}
                />
                {conta.trim() !== "" && !valida && (
                  <p className="text-xs text-destructive">{t("pesquisa.adicionarRede.contaInvalida", { rede: info.nome })}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="eyebrow">{t("pesquisa.novo.quantidade.rotuloPublicacoes")}</label>
                <Select value={limite} onValueChange={setLimite} disabled={adicionar.isPending}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUANTIDADES.map((q) => (
                      <SelectItem key={q} value={q}>
                        {t("pesquisa.publicacoes.contagem", { count: Number(q) })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {!info.lePublicacoes && (
              <p className="flex items-start gap-2 rounded-lg border bg-accent/40 p-3 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" aria-hidden />
                {t(`pesquisa.adicionarRede.semLeitura.${info.id}`)}
              </p>
            )}

            {e ? (
              <CustoCompacto
                totalUsd={e.totalUsd}
                linhas={[
                  { rotulo: t("pesquisa.custo.coleta"), usd: e.coletaUsd },
                  { rotulo: t("pesquisa.custo.leituraConteudo"), usd: e.leituraUsd },
                ]}
                explicacao={t("pesquisa.analisar.explicacao")}
                hojeUsd={e.hojeUsd}
                orcamentoUsdDia={e.orcamentoUsdDia}
              />
            ) : (
              <p className="text-xs text-muted-foreground">{t("pesquisa.comum.calculandoCusto")}</p>
            )}

            {faltaChave && (
              <p className="text-sm text-destructive">
                <Trans
                  chave="pesquisa.chaves.falta"
                  params={{ count: 1, um: !e.chaves.apify ? "Apify" : "OpenRouter", dois: "" }}
                  componentes={{
                    b: <Fragment />,
                    link: <Link to="/config" onClick={fechar} className="underline underline-offset-4" />,
                  }}
                />
              </p>
            )}
            {erro && (
              <p role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            )}

            <DialogFooter>
              <Button type="submit" disabled={!valida || !e || Boolean(faltaChave) || adicionar.isPending} className="gap-2">
                {adicionar.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
                {t("pesquisa.adicionarRede.enviar")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
