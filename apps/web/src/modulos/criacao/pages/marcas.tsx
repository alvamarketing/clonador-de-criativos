import { useCallback, useState } from "react"
import { CircleCheck, Images, Plus } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { MarcaCard, MarcaCardNovo } from "@/modulos/criacao/components/marca-card"
import { MarcaPainel, NOVA } from "@/modulos/criacao/components/marca-painel"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { useMarcas } from "@/modulos/criacao/lib/queries"
import type { Marca } from "@/modulos/criacao/lib/types"

const GRADE = "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"

export function MarcasPage() {
  const marcas = useMarcas()
  const lista = marcas.data
  // O painel guarda a última marca aberta mesmo fechado: ele ainda aparece enquanto desliza para fora.
  const [destino, setDestino] = useState(NOVA)
  const [aberto, setAberto] = useState(false)
  const [sujo, setSujo] = useState(false)
  // Saída que está esperando a pessoa decidir o que fazer com as alterações: fechar (null) ou abrir outra marca.
  const [saida, setSaida] = useState<{ para: string | null } | null>(null)
  const [recadoDoPainel, setRecadoDoPainel] = useState<string | null>(null)
  const [recadoDaPagina, setRecadoDaPagina] = useState<string | null>(null)

  const abrir = (para: string) => {
    setDestino(para)
    setAberto(true)
    setSaida(null)
    setRecadoDoPainel(null)
    setRecadoDaPagina(null)
  }
  const fechar = () => {
    setAberto(false)
    setSaida(null)
  }
  // Fechar o painel ou abrir outra marca com alteração pendente não acontece na hora: antes pergunta.
  const pedir = (para: string | null) => {
    if (aberto && para === destino) return
    if (aberto && sujo) {
      setSaida({ para })
      return
    }
    if (para === null) fechar()
    else abrir(para)
  }
  const descartar = () => {
    if (!saida) return
    if (saida.para === null) fechar()
    else abrir(saida.para)
  }
  // Salvar resolve a pendência: quem salvou continua onde estava.
  const aoMudarSujo = useCallback((v: boolean) => {
    setSujo(v)
    if (!v) setSaida(null)
  }, [])

  const nomeDe = (id: string) => lista?.find((m) => m.id === id)?.nome
  const descarte =
    saida &&
    (saida.para === null
      ? t("criacao.marcas.descarteFechar")
      : saida.para === NOVA
        ? t("criacao.marcas.descarteNova")
        : t("criacao.marcas.descarteOutra", {
            nome: nomeDe(saida.para) ?? t("criacao.marcas.outraMarca"),
          }))

  const aoCriar = (m: Marca) => {
    setDestino(m.id)
    setRecadoDoPainel(t("criacao.marcas.recadoCriada"))
  }
  const aoApagar = (m: Marca) => {
    setRecadoDaPagina(t("criacao.marcas.recadoApagada", { nome: m.nome }))
    fechar()
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("criacao.menu.grupo")}
        titulo={t("criacao.menu.marcas")}
        descricao={t("criacao.marcas.descricao")}
        acao={
          <Button onClick={() => pedir(NOVA)} className="gap-2">
            <Plus className="size-4" />
            {t("criacao.marcas.nova")}
          </Button>
        }
      />

      {recadoDaPagina && (
        <Aviso tom="info" icone={<CircleCheck className="size-4" />}>
          {recadoDaPagina}
        </Aviso>
      )}

      {marcas.isError ? (
        <ErroDeCarga
          erro={marcas.error}
          aoTentar={() => void marcas.refetch()}
        />
      ) : marcas.isLoading || !lista ? (
        <div className={GRADE} aria-hidden>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-80 rounded-xl" />
          ))}
        </div>
      ) : lista.length > 0 ? (
        <ul className={GRADE} aria-label={t("criacao.marcas.lista")}>
          {lista.map((m) => (
            <li key={m.id} className="flex">
              <MarcaCard marca={m} aoAbrir={() => pedir(m.id)} />
            </li>
          ))}
          <li className="flex">
            <MarcaCardNovo aoAbrir={() => pedir(NOVA)} />
          </li>
        </ul>
      ) : (
        <EmptyState
          icone={<Images className="size-5" />}
          titulo={t("criacao.marcas.vazioTitulo")}
          texto={t("criacao.marcas.vazioTexto")}
        />
      )}

      <MarcaPainel
        aberto={aberto}
        destino={destino}
        nomeNaLista={destino === NOVA ? undefined : nomeDe(destino)}
        recado={recadoDoPainel}
        descarte={descarte}
        aoPedirFechar={() => pedir(null)}
        aoDescartar={descartar}
        aoContinuar={() => setSaida(null)}
        aoCriar={aoCriar}
        aoApagar={aoApagar}
        aoMudarSujo={aoMudarSujo}
      />
    </div>
  )
}
