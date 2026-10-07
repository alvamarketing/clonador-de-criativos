import { useState } from "react"
import { Link } from "react-router"
import { motion } from "motion/react"
import {
  Funnel,
  LoaderCircle,
  Megaphone,
  Search,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { fmtData, fmtUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { itemLista } from "@/modulos/pesquisa/components/perfil-card"
import { nomeDoPais } from "@/modulos/pesquisa/lib/google"
import { andaSozinho, andamentoDoEstado } from "../lib/andamento"
import { useApagarFunil } from "../lib/queries"
import type { FunilResumo } from "../lib/types"
import { SeloDoFunil } from "./funil-selo"

const ICONE_DO_MODO: Record<FunilResumo["modo"], LucideIcon> = {
  pessoa: UserRound,
  anuncios: Megaphone,
  google: Search,
}

/** O modo do funil, em um selo pequeno: Pessoa (a página de uma pessoa ou empresa), Anúncios por palavra ou Google. */
function SeloDoModo({ modo }: { modo: FunilResumo["modo"] }) {
  const Icone = ICONE_DO_MODO[modo]
  return (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <Icone aria-hidden />
      {t(`funil.modo.${modo}`)}
    </Badge>
  )
}

/** Um funil na lista: a palavra, o país, o modo, em que pé está, quantos concorrentes e quanto custou. */
export function FunilCard({ funil }: { funil: FunilResumo }) {
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const apagar = useApagarFunil(funil.id)
  const removendo = apagar.isPending || apagar.isSuccess
  // Funil parado na escolha não anda: sem barra de andamento, que sugeriria o contrário.
  const andando = andaSozinho(funil.estado)
  const meta = [
    nomeDoPais(funil.pais, localeAtual()),
    fmtData(funil.criadoEm),
  ].join(" · ")

  return (
    <motion.div
      variants={itemLista}
      whileHover={{ y: -3 }}
      className="surface surface-hover relative space-y-4 p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <Link
            to={`/funil/${funil.id}`}
            aria-label={t("funil.card.abrir", { termo: funil.termo })}
            className="block rounded-md after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            <span className="flex items-center gap-2 text-lg font-medium break-words">
              <Funnel className="size-4 shrink-0 text-brand-soft" aria-hidden />
              {funil.termo}
            </span>
          </Link>
          <p className="text-xs text-muted-foreground">{meta}</p>
        </div>
        {!confirmando && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={t("funil.card.remover")}
            aria-label={t("funil.card.remover")}
            onClick={() => setConfirmando(true)}
            className="relative z-10 shrink-0 text-muted-foreground"
          >
            <Trash2 />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SeloDoModo modo={funil.modo} />
        <SeloDoFunil estado={funil.estado} />
        <p className="text-xs text-muted-foreground tabular-nums">
          {funil.concorrentes > 0 && (
            <>
              <b className="font-semibold text-foreground">
                {funil.modo === "pessoa"
                  ? t("funil.card.ofertas", { count: funil.concorrentes })
                  : t("funil.card.concorrentes", { count: funil.concorrentes })}
              </b>{" "}
              ·{" "}
            </>
          )}
          {t("funil.card.gasto", { valor: fmtUsd(funil.gastoUsd) })}
        </p>
      </div>

      {andando && (
        <Progress
          value={andamentoDoEstado(funil.estado, funil.modo)}
          aria-label={t("funil.card.andamento")}
          className="h-1.5"
        />
      )}

      {funil.estado === "falhou" && (
        <p
          title={funil.erro ?? undefined}
          className="line-clamp-3 text-sm leading-relaxed text-destructive"
        >
          {funil.erro ?? t("funil.card.falhouSemMotivo")}
        </p>
      )}

      {confirmando && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-t pt-3">
          <p className="mr-auto min-w-0 text-xs leading-relaxed text-muted-foreground">
            {t("funil.card.confirmar")}
          </p>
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
            {t("funil.card.cancelar")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={removendo}
            onClick={() => {
              setErro(null)
              apagar.mutate(undefined, { onError: (e) => setErro(e.message) })
            }}
            className="gap-1.5"
          >
            {removendo && <LoaderCircle className="animate-spin" />}
            {t("funil.card.confirmarRemocao")}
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
