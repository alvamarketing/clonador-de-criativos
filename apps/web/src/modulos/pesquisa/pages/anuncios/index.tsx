import { motion } from "motion/react"
import { Megaphone } from "lucide-react"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { PageHeader } from "@/components/page-header"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import {
  BotaoNovoPedido,
  ErroDaLista,
  GRADE_DA_LISTA,
} from "@/modulos/pesquisa/components/historico-lista"
import { PedidoCard } from "@/modulos/pesquisa/components/pedido-card"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { usePedidos } from "@/modulos/pesquisa/lib/queries"

/** Histórico dos pedidos de anúncios: por palavra e por site, juntos. Pedir de novo é pelo botão Novo pedido. */
export function AnunciosPage() {
  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const { data, isLoading, error, refetch } = usePedidos(undefined, etiqueta)
  useTentarDeNovoSeForaDoAr(error, refetch)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.anuncios.titulo")}
        descricao={t("pesquisa.anuncios.descricao")}
        acao={<BotaoNovoPedido fonte="anuncios" />}
      />

      <FiltroEtiquetas lista="pedidos" />

      {error && !data ? (
        <ErroDaLista
          erro={error}
          titulo={t("pesquisa.anuncios.erroCarregar")}
        />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[190px] rounded-xl" />
          ))}
        </div>
      ) : data.length === 0 && etiqueta ? (
        <VazioDaEtiqueta aoLimpar={() => definir(null)} />
      ) : data.length === 0 ? (
        <EstadoVazio
          icone={<Megaphone className="size-5" />}
          titulo={t("pesquisa.anuncios.vazioTitulo")}
          texto={t("pesquisa.anuncios.vazioTexto")}
          acao={
            <BotaoNovoPedido
              fonte="anuncios"
              rotulo={t("pesquisa.anuncios.vazioAcao")}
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
          {data.map((p) => (
            <PedidoCard key={p.id} pedido={p} aoEscolherEtiqueta={definir} />
          ))}
        </motion.div>
      )}
    </div>
  )
}
