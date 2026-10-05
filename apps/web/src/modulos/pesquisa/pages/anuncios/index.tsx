import { Link } from "react-router"
import { motion } from "motion/react"
import { Megaphone, Plus, SearchX, ServerOff } from "lucide-react"
import { Aviso } from "@/components/aviso"
import {
  mensagemDeErro,
  useTentarDeNovoSeForaDoAr,
} from "@/modulos/pesquisa/components/anuncios-util"
import { PageHeader } from "@/components/page-header"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import { PedidoCard } from "@/modulos/pesquisa/components/pedido-card"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { usePedidos } from "@/modulos/pesquisa/lib/queries"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

const NOVO_PEDIDO = "/?tipo=palavra"

export function AnunciosPage() {
  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const { data, isLoading, error, refetch } = usePedidos("palavra", etiqueta)
  useTentarDeNovoSeForaDoAr(error, refetch)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.anuncios.titulo")}
        descricao={t("pesquisa.anuncios.descricao")}
        acao={
          <Button asChild className="gap-2">
            <Link to={NOVO_PEDIDO}>
              <Plus className="size-4" />
              {t("pesquisa.menu.novoPedido")}
            </Link>
          </Button>
        }
      />

      <FiltroEtiquetas lista="anuncios" />

      {error && !data ? (
        <ListaComErro erro={error} />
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
            <Button asChild className="mt-2 gap-2">
              <Link to={NOVO_PEDIDO}>
                <Plus className="size-4" />
                {t("pesquisa.anuncios.vazioAcao")}
              </Link>
            </Button>
          }
        />
      ) : (
        <motion.div
          className="grid gap-4 md:grid-cols-2"
          variants={grade}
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

function ListaComErro({ erro }: { erro: unknown }) {
  const { fora, texto } = mensagemDeErro(erro)
  return (
    <Aviso
      icone={
        fora ? <ServerOff className="size-4" /> : <SearchX className="size-4" />
      }
      tom={fora ? "info" : "perigo"}
    >
      <b className="font-medium text-foreground">
        {fora
          ? t("pesquisa.comum.servidorDesligado")
          : t("pesquisa.anuncios.erroCarregar")}
      </b>{" "}
      {texto}
    </Aviso>
  )
}
