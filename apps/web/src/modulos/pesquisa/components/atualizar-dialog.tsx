import { Fragment, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { LoaderCircle, RefreshCw } from "lucide-react"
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
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"

const QUANTIDADES = ["10", "20", "30", "50"]

export type AlvoDaAtualizacao = { tipo: "acompanhado" | "conta"; id: string }

/**
 * Atualizar: busca só o que é novo desde a última coleta e renova seguidores e números. Mostra o custo máximo antes
 * e só gasta quando a pessoa clica em Atualizar agora. Coleta que já está andando não se repete.
 */
export function AtualizarDialog({
  alvo,
  nome,
  rotulo,
  variante = "outline",
  tamanho = "default",
}: {
  alvo: AlvoDaAtualizacao
  /** Nome do perfil ou da conta, para o título. */
  nome: string
  /** Texto do botão que abre a janela. */
  rotulo: string
  variante?: "default" | "outline" | "ghost"
  tamanho?: "default" | "sm"
}) {
  const [aberto, setAberto] = useState(false)
  const [limite, setLimite] = useState("20")
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const cliente = useQueryClient()

  const estimativa = useQuery({
    queryKey: ["estimativa-atualizacao", alvo.tipo, alvo.id, limite],
    queryFn: () =>
      apiPesquisa.estimarAtualizacao(alvo.tipo === "conta" ? { contaId: alvo.id } : { acompanhadoId: alvo.id }, Number(limite)),
    enabled: aberto,
  })

  const atualizar = useMutation({
    mutationFn: () => (alvo.tipo === "conta" ? apiPesquisa.atualizarConta(alvo.id, Number(limite)) : apiPesquisa.atualizarAcompanhado(alvo.id, Number(limite))),
    onSuccess: (r) => {
      void cliente.invalidateQueries({ queryKey: ["acompanhado"] })
      void cliente.invalidateQueries({ queryKey: ["perfil"] })
      void cliente.invalidateQueries({ queryKey: ["perfis"] })
      if (r.iniciadas === 0) return setAviso(t("pesquisa.atualizar.jaAndando"))
      setAberto(false)
    },
    onError: (e) => setErro(e.message),
  })

  const e = estimativa.data
  const faltaChave = e && (!e.chaves.apify || (e.leituraUsd > 0 && !e.chaves.openrouter))

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v)
        if (!v) {
          setErro(null)
          setAviso(null)
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant={variante} size={tamanho} className="gap-2">
          <RefreshCw className="size-4" aria-hidden />
          {rotulo}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          className="space-y-5"
          onSubmit={(ev) => {
            ev.preventDefault()
            setErro(null)
            setAviso(null)
            atualizar.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("pesquisa.atualizar.titulo", { nome })}</DialogTitle>
            <DialogDescription>{t("pesquisa.atualizar.descricao")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <label className="eyebrow">{t("pesquisa.atualizar.quantidade")}</label>
            <Select value={limite} onValueChange={setLimite} disabled={atualizar.isPending}>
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

          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[
                { rotulo: t("pesquisa.custo.coleta"), usd: e.coletaUsd },
                { rotulo: t("pesquisa.custo.leituraConteudo"), usd: e.leituraUsd },
              ]}
              explicacao={t("pesquisa.atualizar.explicacao")}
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
                  link: <Link to="/config" onClick={() => setAberto(false)} className="underline underline-offset-4" />,
                }}
              />
            </p>
          )}
          {aviso && (
            <p role="status" className="text-sm text-muted-foreground">
              {aviso}
            </p>
          )}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" disabled={!e || Boolean(faltaChave) || atualizar.isPending} className="gap-2">
              {atualizar.isPending && <LoaderCircle className="size-4 animate-spin" />}
              {t("pesquisa.atualizar.enviar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
