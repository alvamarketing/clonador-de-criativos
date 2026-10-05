import { motion } from "motion/react"
import { Info, ServerOff, Share2 } from "lucide-react"
import { Link } from "react-router"
import { Aviso } from "@/components/aviso"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { Trans } from "@/components/trans"
import { t } from "@/lib/i18n"
import { AcompanhadoCard } from "@/modulos/pesquisa/components/acompanhado-card"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import {
  BotaoNovoPedido,
  ErroDaLista,
  GRADE_DA_LISTA,
} from "@/modulos/pesquisa/components/historico-lista"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import { PerfilCard } from "@/modulos/pesquisa/components/perfil-card"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { usePerfis } from "@/modulos/pesquisa/lib/queries"

const COLUNAS = "grid gap-4 md:grid-cols-2 xl:grid-cols-3"

/** Histórico dos perfis de redes sociais que a pessoa acompanha. Analisar um perfil novo é pelo botão Novo pedido. */
export function RedesPage() {
  const { etiqueta, definir } = useFiltroDeEtiqueta()
  // Com o servidor desligado, a lista já mostra os exemplos e tenta de novo sozinha (usePerfis).
  const { data, isLoading, error } = usePerfis(etiqueta)

  const semAcompanhados =
    data && !data.modoDemo && data.acompanhados.length === 0

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("pesquisa.redes.titulo")}
        descricao={t("pesquisa.redes.descricao")}
        acao={<BotaoNovoPedido fonte="redes" />}
      />

      {data?.servidorFora && (
        <Aviso icone={<ServerOff className="size-4" />}>
          <Trans
            chave="pesquisa.redes.avisoServidor"
            componentes={{
              codigo: (
                <code className="rounded bg-background/60 px-1.5 py-0.5 text-foreground" />
              ),
            }}
          />
        </Aviso>
      )}
      {data?.modoDemo && !data.servidorFora && (
        <Aviso icone={<Info className="size-4" />}>
          <Trans
            chave="pesquisa.redes.avisoDemo"
            componentes={{
              link: (
                <Link
                  to="/config"
                  className="text-foreground underline underline-offset-4"
                />
              ),
            }}
          />
        </Aviso>
      )}

      <FiltroEtiquetas lista="organico" />

      {error && !data ? (
        <ErroDaLista erro={error} titulo={t("pesquisa.redes.erroCarregar")} />
      ) : isLoading || !data ? (
        <div className={COLUNAS}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[190px] rounded-xl" />
          ))}
        </div>
      ) : semAcompanhados && etiqueta ? (
        <VazioDaEtiqueta aoLimpar={() => definir(null)} />
      ) : semAcompanhados ? (
        <EstadoVazio
          icone={<Share2 className="size-5" />}
          titulo={t("pesquisa.redes.vazioTitulo")}
          texto={t("pesquisa.redes.vazioTexto")}
          acao={
            <BotaoNovoPedido
              fonte="redes"
              rotulo={t("pesquisa.redes.vazioAcao")}
              className="mt-2"
            />
          }
        />
      ) : (
        <motion.div
          className={COLUNAS}
          variants={GRADE_DA_LISTA}
          initial="oculto"
          animate="visivel"
        >
          {data.modoDemo
            ? data.perfis.map((p) => <PerfilCard key={p.id} perfil={p} />)
            : data.acompanhados.map((a) => (
                <AcompanhadoCard
                  key={a.id}
                  acompanhado={a}
                  aoEscolherEtiqueta={definir}
                />
              ))}
        </motion.div>
      )}
    </div>
  )
}
