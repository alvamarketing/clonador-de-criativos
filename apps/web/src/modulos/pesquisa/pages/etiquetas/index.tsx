import { useMemo, useState } from "react"
import { motion } from "motion/react"
import {
  Building2,
  Search,
  SearchX,
  Star,
  Tags,
  UserRound,
  X,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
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
  dividirEmGrupos,
  filtrarPorTipoEBusca,
  situacaoDoGrupo,
  type FiltroDeTipo,
  type GrupoDeEtiquetas,
} from "@/modulos/pesquisa/lib/etiquetas"
import { useGrupoDeEtiquetas } from "@/modulos/pesquisa/lib/grupo-etiquetas"
import { useEtiquetas } from "@/modulos/pesquisa/lib/queries"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

/**
 * Pessoas e negócios: tudo o que o app reconheceu nas pesquisas, uma etiqueta por pessoa ou negócio, em dois grupos.
 * "Favoritos" são os que a pessoa acompanha (a estrela marca); "Apareceram nas pesquisas" são os outros. O tipo, a busca e
 * "Mostrar ocultas" valem nos dois grupos, e o número de cada aba já conta com eles. O grupo mora na URL (?grupo=...).
 */
export function EtiquetasPage() {
  const [busca, setBusca] = useState("")
  const [tipo, setTipo] = useState<FiltroDeTipo>("todos")
  const [ocultas, setOcultas] = useState(false)
  // Quando o servidor recusa uma estrela, o cartão já mudou de grupo e saiu da tela: o aviso mora aqui, na página.
  const [erroDaEstrela, setErroDaEstrela] = useState<string | null>(null)
  const { data, isLoading, error, refetch } = useEtiquetas(ocultas)
  useTentarDeNovoSeForaDoAr(error, refetch)
  const { grupo, definir: abrirGrupo } = useGrupoDeEtiquetas(data)

  const doGrupo = useMemo(() => dividirEmGrupos(data ?? []), [data])
  const filtradas = useMemo(
    () => dividirEmGrupos(filtrarPorTipoEBusca(data ?? [], tipo, busca)),
    [data, tipo, busca]
  )
  const filtrando = tipo !== "todos" || busca.trim() !== ""
  const situacao =
    data && grupo
      ? situacaoDoGrupo({
          grupo,
          doGrupo: doGrupo[grupo].length,
          visiveis: filtradas[grupo].length,
          total: data.length,
        })
      : undefined
  // Sem favorito nenhum, a estrela ainda é novidade: uma dica curta explica para que ela serve.
  const comDica =
    grupo === "outros" &&
    doGrupo.favoritos.length === 0 &&
    (data?.length ?? 0) > 0

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.etiquetas.titulo")}
        descricao={t("pesquisa.etiquetas.descricao")}
      />

      <div className="space-y-4">
        {data && grupo ? (
          <Segmentado<GrupoDeEtiquetas>
            rotulo={t("pesquisa.etiquetas.grupo.rotulo")}
            valor={grupo}
            opcoes={[
              {
                valor: "favoritos",
                texto: t("pesquisa.etiquetas.grupo.favoritos", {
                  n: filtradas.favoritos.length,
                }),
                icone: Star,
              },
              {
                valor: "outros",
                texto: t("pesquisa.etiquetas.grupo.outros", {
                  n: filtradas.outros.length,
                }),
                icone: Search,
              },
            ]}
            aoMudar={abrirGrupo}
          />
        ) : (
          <Skeleton className="h-10 w-full max-w-md rounded-xl" />
        )}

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
      </div>

      {erroDaEstrela && (
        <p role="alert" className="text-sm text-destructive">
          {erroDaEstrela}
        </p>
      )}

      {comDica && (
        <Aviso icone={<Star className="size-4" />}>
          <p>{t("pesquisa.etiquetas.grupo.dica")}</p>
        </Aviso>
      )}

      {error && !data ? (
        <ErroDeCarga erro={error} aoTentar={() => void refetch()} />
      ) : isLoading || !data || !grupo ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[130px] rounded-xl" />
          ))}
        </div>
      ) : situacao === "semEtiquetas" ? (
        <EstadoVazio
          icone={<Tags className="size-5" />}
          titulo={t("pesquisa.etiquetas.pagina.vazioTitulo")}
          texto={t("pesquisa.etiquetas.pagina.vazioTexto")}
        />
      ) : situacao === "semFavoritos" ? (
        <EstadoVazio
          icone={<Star className="size-5" />}
          titulo={t("pesquisa.etiquetas.grupo.semFavoritosTitulo")}
          texto={t("pesquisa.etiquetas.grupo.semFavoritosTexto")}
        />
      ) : situacao === "todosSaoFavoritos" ? (
        <EstadoVazio
          icone={<Star className="size-5" />}
          titulo={t("pesquisa.etiquetas.grupo.todosFavoritosTitulo")}
          texto={t("pesquisa.etiquetas.grupo.todosFavoritosTexto")}
        />
      ) : situacao === "semResultado" ? (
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
          // Trocar de grupo ou filtrar recomeça a entrada dos cartões, como nas outras listas.
          key={`${grupo}-${tipo}-${ocultas}`}
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {filtradas[grupo].map((e) => (
            <EtiquetaCard
              key={e.id}
              etiqueta={e}
              aoMudarErro={setErroDaEstrela}
            />
          ))}
        </motion.div>
      )}
    </div>
  )
}
