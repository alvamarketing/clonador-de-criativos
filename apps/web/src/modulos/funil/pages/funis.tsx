import { Link } from "react-router"
import { motion } from "motion/react"
import { Funnel, Plus } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import {
  ErroDaLista,
  GRADE_DA_LISTA,
} from "@/modulos/pesquisa/components/historico-lista"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import { FunilCard } from "../components/funil-card"
import { useFunis } from "../lib/queries"

/** O botão que leva ao formulário. No estado vazio ganha o texto que convida ao primeiro funil. */
function BotaoNovoFunil({
  rotulo,
  className,
}: {
  rotulo: string
  className?: string
}) {
  return (
    <Button asChild className={className}>
      <Link to="/funil/novo" className="gap-2">
        <Plus className="size-4" aria-hidden />
        {rotulo}
      </Link>
    </Button>
  )
}

/** O histórico dos funis. Fazer um funil novo é pelo botão Novo funil. */
export function FunisPage() {
  const { data, isLoading, error, refetch } = useFunis()
  useTentarDeNovoSeForaDoAr(error, refetch)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("funil.lista.titulo")}
        descricao={t("funil.lista.descricao")}
        acao={<BotaoNovoFunil rotulo={t("funil.lista.novo")} />}
      />

      {error && !data ? (
        <ErroDaLista erro={error} titulo={t("funil.lista.erroCarregar")} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-[130px] rounded-xl" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <EstadoVazio
          icone={<Funnel className="size-5" aria-hidden />}
          titulo={t("funil.lista.vazioTitulo")}
          texto={t("funil.lista.vazioTexto")}
          acao={
            <BotaoNovoFunil
              rotulo={t("funil.lista.vazioAcao")}
              className="mt-2"
            />
          }
        />
      ) : (
        <motion.div
          className="grid gap-4 md:grid-cols-2"
          variants={GRADE_DA_LISTA}
          initial="oculto"
          animate="visivel"
        >
          {data.map((f) => (
            <FunilCard key={f.id} funil={f} />
          ))}
        </motion.div>
      )}
    </div>
  )
}
