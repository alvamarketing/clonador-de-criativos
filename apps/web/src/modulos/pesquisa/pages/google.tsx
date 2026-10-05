import { motion } from "motion/react"
import { Search } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import { GoogleBuscaCard } from "@/modulos/pesquisa/components/google-busca-card"
import {
  BotaoNovoPedido,
  ErroDaLista,
  GRADE_DA_LISTA,
} from "@/modulos/pesquisa/components/historico-lista"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { useBuscasGoogle } from "@/modulos/pesquisa/lib/queries"

/** Histórico das buscas no Google. Fazer uma busca nova é pelo botão Novo pedido. */
export function GooglePage() {
  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const { data, isLoading, error, refetch } = useBuscasGoogle(etiqueta)
  useTentarDeNovoSeForaDoAr(error, refetch)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.google.titulo")}
        descricao={t("pesquisa.google.descricao")}
        acao={<BotaoNovoPedido fonte="google" />}
      />

      <FiltroEtiquetas lista="buscas" />

      {error && !data ? (
        <ErroDaLista erro={error} titulo={t("pesquisa.google.erroCarregar")} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-[130px] rounded-xl" />
          ))}
        </div>
      ) : data.length === 0 && etiqueta ? (
        <VazioDaEtiqueta aoLimpar={() => definir(null)} />
      ) : data.length === 0 ? (
        <EstadoVazio
          icone={<Search className="size-5" />}
          titulo={t("pesquisa.google.vazioTitulo")}
          texto={t("pesquisa.google.vazioTexto")}
          acao={
            <BotaoNovoPedido
              fonte="google"
              rotulo={t("pesquisa.google.vazioAcao")}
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
          {data.map((b) => (
            <GoogleBuscaCard
              key={b.id}
              busca={b}
              aoEscolherEtiqueta={definir}
            />
          ))}
        </motion.div>
      )}
    </div>
  )
}
