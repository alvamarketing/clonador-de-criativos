import { useMemo, useState } from "react"
import { motion } from "motion/react"
import { Building2, SearchX, Tags, UserRound, X } from "lucide-react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { PageHeader } from "@/components/page-header"
import { Segmentado } from "@/components/segmentado"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { EtiquetaCard } from "@/modulos/pesquisa/components/etiqueta-card"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import {
  filtrarPorTipoEBusca,
  type FiltroDeTipo,
} from "@/modulos/pesquisa/lib/etiquetas"
import { useEtiquetas } from "@/modulos/pesquisa/lib/queries"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

/** Pessoas e negócios: tudo o que o app reconheceu nas pesquisas, uma etiqueta por pessoa ou negócio. */
export function EtiquetasPage() {
  const [busca, setBusca] = useState("")
  const [tipo, setTipo] = useState<FiltroDeTipo>("todos")
  const [ocultas, setOcultas] = useState(false)
  const { data, isLoading, error, refetch } = useEtiquetas(ocultas)
  useTentarDeNovoSeForaDoAr(error, refetch)

  const visiveis = useMemo(
    () => filtrarPorTipoEBusca(data ?? [], tipo, busca),
    [data, tipo, busca]
  )
  const filtrando = tipo !== "todos" || busca.trim() !== ""

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.etiquetas.titulo")}
        descricao={t("pesquisa.etiquetas.descricao")}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Input
          type="search"
          value={busca}
          onChange={(ev) => setBusca(ev.target.value)}
          placeholder={t("pesquisa.etiquetas.pagina.buscar")}
          aria-label={t("pesquisa.etiquetas.pagina.buscarRotulo")}
          autoComplete="off"
          className="h-9 w-full sm:w-72"
        />
        <Segmentado<FiltroDeTipo>
          rotulo={t("pesquisa.etiquetas.filtro.tipo")}
          valor={tipo}
          opcoes={[
            { valor: "todos", texto: t("pesquisa.etiquetas.filtro.todos") },
            {
              valor: "pessoa",
              texto: t("pesquisa.etiquetas.filtro.pessoas"),
              icone: UserRound,
            },
            {
              valor: "negocio",
              texto: t("pesquisa.etiquetas.filtro.negocios"),
              icone: Building2,
            },
          ]}
          aoMudar={setTipo}
        />
        <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={ocultas}
            onChange={(ev) => setOcultas(ev.target.checked)}
            className="size-4 accent-[var(--brand)]"
          />
          {t("pesquisa.etiquetas.pagina.mostrarOcultas")}
        </label>
      </div>

      {error && !data ? (
        <ErroDeCarga erro={error} aoTentar={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[130px] rounded-xl" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <EstadoVazio
          icone={<Tags className="size-5" />}
          titulo={t("pesquisa.etiquetas.pagina.vazioTitulo")}
          texto={t("pesquisa.etiquetas.pagina.vazioTexto")}
        />
      ) : visiveis.length === 0 ? (
        <EstadoVazio
          icone={<SearchX className="size-5" />}
          titulo={t("pesquisa.etiquetas.pagina.nenhumaTitulo")}
          texto={t("pesquisa.etiquetas.pagina.nenhumaTexto")}
          acao={
            filtrando && (
              <Button
                type="button"
                variant="outline"
                className="mt-2 gap-2"
                onClick={() => {
                  setBusca("")
                  setTipo("todos")
                }}
              >
                <X className="size-4" />
                {t("pesquisa.etiquetas.pagina.limpar")}
              </Button>
            )
          }
        />
      ) : (
        <motion.div
          // Filtrar recomeça a entrada dos cartões, como nas outras listas.
          key={`${tipo}-${ocultas}`}
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {visiveis.map((e) => (
            <EtiquetaCard key={e.id} etiqueta={e} />
          ))}
        </motion.div>
      )}
    </div>
  )
}
