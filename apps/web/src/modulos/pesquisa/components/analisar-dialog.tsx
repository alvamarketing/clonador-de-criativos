import { Fragment, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CustoCompacto } from "@/components/custo-compacto"
import { Link, useNavigate } from "react-router"
import { LoaderCircle, Plus } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Trans } from "@/components/trans"
import { t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { redeDe, type Rede } from "@/modulos/pesquisa/lib/redes"
import { SeletorDeRede } from "./seletor-de-rede"

const QUANTIDADES = ["10", "20", "30", "50"]

/** Pede o perfil, mostra o custo estimado e só gasta quando a pessoa clica em Analisar. */
export function AnalisarDialog({
  habilitado,
  motivoDesabilitado,
}: {
  habilitado: boolean
  motivoDesabilitado: string
}) {
  const [aberto, setAberto] = useState(false)
  const [usuario, setUsuario] = useState("")
  const [plataforma, setPlataforma] = useState<Rede>("instagram")
  const [limite, setLimite] = useState("20")
  const [erro, setErro] = useState<string | null>(null)
  const navegar = useNavigate()
  const cliente = useQueryClient()

  const estimativa = useQuery({
    queryKey: ["estimativa", limite, plataforma],
    queryFn: () => apiPesquisa.estimarAnalise(Number(limite), plataforma),
    enabled: aberto,
  })

  const analisar = useMutation({
    mutationFn: () => apiPesquisa.iniciarAnalise(usuario, Number(limite), plataforma),
    onSuccess: (r) => {
      setAberto(false)
      setUsuario("")
      setErro(null)
      void cliente.invalidateQueries({ queryKey: ["perfis"] })
      navegar(r.acompanhadoId ? `/organico/${r.acompanhadoId}` : `/perfil/${r.perfilId}`)
    },
    onError: (e) => setErro(e.message),
  })

  const e = estimativa.data
  const rede = redeDe(plataforma)
  const valida = rede.limpar(usuario) !== null
  const faltaChave = e && (!e.chaves.apify || (e.leituraUsd > 0 && !e.chaves.openrouter))

  if (!habilitado) {
    return (
      <Button disabled className="gap-2" title={motivoDesabilitado}>
        <Plus className="size-4" />
        {t("pesquisa.analisar.botao")}
      </Button>
    )
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v)
        if (!v) setErro(null)
      }}
    >
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="size-4" />
          {t("pesquisa.analisar.botao")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          className="space-y-5"
          onSubmit={(ev) => {
            ev.preventDefault()
            setErro(null)
            if (valida) analisar.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("pesquisa.analisar.titulo")}</DialogTitle>
            <DialogDescription>
              {t("pesquisa.analisar.descricao")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="eyebrow">{t("pesquisa.novo.rede")}</p>
              <SeletorDeRede valor={plataforma} aoMudar={setPlataforma} desabilitado={analisar.isPending} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="perfil" className="eyebrow">
                {t("pesquisa.analisar.perfil")}
              </label>
              <Input
                id="perfil"
                value={usuario}
                onChange={(ev) => setUsuario(ev.target.value)}
                placeholder={rede.exemplo}
                autoComplete="off"
                spellCheck={false}
                autoFocus
                disabled={analisar.isPending}
              />
            </div>
            <div className="space-y-1.5">
              <label className="eyebrow">
                {t("pesquisa.novo.quantidade.rotuloPublicacoes")}
              </label>
              <Select
                value={limite}
                onValueChange={setLimite}
                disabled={analisar.isPending}
              >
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

          {e ? (
            <CustoCompacto
              totalUsd={e.totalUsd}
              linhas={[
                { rotulo: t("pesquisa.custo.coleta"), usd: e.coletaUsd },
                {
                  rotulo: t("pesquisa.custo.leituraConteudo"),
                  usd: e.leituraUsd,
                },
              ]}
              explicacao={t("pesquisa.analisar.explicacao")}
              hojeUsd={e.hojeUsd}
              orcamentoUsdDia={e.orcamentoUsdDia}
            />
          ) : (
            <p className="text-xs text-muted-foreground">
              {t("pesquisa.comum.calculandoCusto")}
            </p>
          )}

          {faltaChave && (
            <p className="text-sm text-destructive">
              <Trans
                chave="pesquisa.chaves.falta"
                params={{
                  count: 1,
                  um: !e.chaves.apify ? "Apify" : "OpenRouter",
                  dois: "",
                }}
                componentes={{
                  b: <Fragment />,
                  link: (
                    <Link
                      to="/config"
                      onClick={() => setAberto(false)}
                      className="underline underline-offset-4"
                    />
                  ),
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
            <Button
              type="submit"
              disabled={
                !valida ||
                !e ||
                Boolean(faltaChave) ||
                analisar.isPending
              }
              className="gap-2"
            >
              {analisar.isPending && (
                <LoaderCircle className="size-4 animate-spin" />
              )}
              {t("pesquisa.analisar.enviar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
