import { useState } from "react"
import { Link } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { AlertTriangle, LoaderCircle, Search, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { fmtData } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { nomeDoPais, type BuscaResumo } from "@/modulos/pesquisa/lib/google"
import { destinoDoGoogle } from "@/modulos/pesquisa/lib/novo-pedido"
import { EtiquetaSelos } from "./etiqueta-selo"
import { SeloTiraRuido } from "./google-selo-ruido"
import { itemLista } from "./perfil-card"

function Selo({ busca }: { busca: BuscaResumo }) {
  if (busca.status === "buscando")
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t("pesquisa.google.estado.buscando")}
      </Badge>
    )
  if (busca.status === "falhou")
    return (
      <Badge variant="destructive">
        <AlertTriangle />
        {t("pesquisa.google.estado.falhou")}
      </Badge>
    )
  if (busca.varrendo > 0)
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t("pesquisa.google.estado.varrendo")}
      </Badge>
    )
  if (busca.lendo > 0)
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t("pesquisa.google.estado.lendo")}
      </Badge>
    )
  if (busca.sinteseStatus === "gerando")
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t("pesquisa.google.estado.escrevendo")}
      </Badge>
    )
  if (busca.modeloStatus === "gerando")
    return (
      <Badge variant="outline" className="gap-1.5 text-brand-soft">
        <LoaderCircle className="animate-spin" />
        {t("pesquisa.google.estado.gerandoModelo")}
      </Badge>
    )
  return (
    <Badge variant="outline" className={busca.sinteseStatus === "pronta" ? "text-ok" : "text-muted-foreground"}>
      {busca.sinteseStatus === "pronta" ? t("pesquisa.google.estado.sinteseProntaSelo") : t("pesquisa.google.estado.pronta")}
    </Badge>
  )
}

/**
 * Uma busca no Google na lista: a palavra, o país, quantas páginas foram lidas e em que pé está.
 * `aoEscolherEtiqueta`: a tela tem a barra de etiquetas e clicar num selo filtra a lista; sem ela, o selo leva à página da etiqueta.
 */
export function GoogleBuscaCard({ busca, aoEscolherEtiqueta }: { busca: BuscaResumo; aoEscolherEtiqueta?: (id: string) => void }) {
  const cliente = useQueryClient()
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const remover = useMutation({
    mutationFn: () => apiGoogle.apagarBusca(busca.id),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["buscas-google"] }),
    onError: (e) => setErro(e.message),
  })
  const removendo = remover.isPending || remover.isSuccess
  const meta = [nomeDoPais(busca.pais, localeAtual()), busca.marcaNome, fmtData(busca.criadoEm)].filter(Boolean).join(" · ")

  return (
    <motion.div variants={itemLista} whileHover={{ y: -3 }} className="surface surface-hover relative space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Link
            to={destinoDoGoogle(busca.id)}
            aria-label={t("pesquisa.google.card.abrir", { termo: busca.termo })}
            className="block rounded-md after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            <span className="flex items-center gap-2 text-lg font-medium break-words">
              <Search className="size-4 shrink-0 text-brand-soft" />
              {busca.termo}
            </span>
          </Link>
          <p className="text-xs text-muted-foreground">{meta}</p>
          <EtiquetaSelos etiquetas={busca.etiquetas} mais={busca.etiquetasMais} aoEscolher={aoEscolherEtiqueta} />
        </div>
        {!confirmando && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={t("pesquisa.google.card.remover")}
            aria-label={t("pesquisa.google.card.remover")}
            onClick={() => setConfirmando(true)}
            className="relative z-10 shrink-0 text-muted-foreground"
          >
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Selo busca={busca} />
        {busca.tiraRuido && <SeloTiraRuido />}
        {busca.status === "buscado" && (
          <p className="text-xs text-muted-foreground tabular-nums">
            <b className="font-semibold text-foreground">{t("pesquisa.google.card.paginas", { count: busca.paginas })}</b> ·{" "}
            {t("pesquisa.google.card.lidas", { count: busca.lidas })}
          </p>
        )}
      </div>

      {busca.status === "falhou" && (
        <p title={busca.erro ?? undefined} className="line-clamp-3 text-sm leading-relaxed text-destructive">
          {busca.erro ?? t("pesquisa.google.estado.falhouTexto")}
        </p>
      )}

      {confirmando && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-t pt-3">
          <p className="mr-auto min-w-0 text-xs leading-relaxed text-muted-foreground">{t("pesquisa.google.card.confirmar")}</p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            autoFocus
            disabled={removendo}
            onClick={() => {
              setConfirmando(false)
              setErro(null)
            }}
          >
            {t("pesquisa.google.card.cancelar")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={removendo}
            onClick={() => {
              setErro(null)
              remover.mutate()
            }}
            className="gap-1.5"
          >
            {removendo && <LoaderCircle className="animate-spin" />}
            {t("pesquisa.google.card.confirmarRemocao")}
          </Button>
        </div>
      )}
      {erro && (
        <p role="alert" className="relative z-10 text-sm text-destructive">
          {erro}
        </p>
      )}
    </motion.div>
  )
}
