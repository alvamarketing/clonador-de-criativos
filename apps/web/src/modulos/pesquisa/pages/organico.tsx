import { useQuery } from "@tanstack/react-query"
import { motion } from "motion/react"
import { Info, ServerOff } from "lucide-react"
import { Link } from "react-router"
import { Skeleton } from "@/components/ui/skeleton"
import { Trans } from "@/components/trans"
import { t } from "@/lib/i18n"
import { AnalisarDialog } from "@/modulos/pesquisa/components/analisar-dialog"
import { PageHeader } from "@/components/page-header"
import { AcompanhadoCard } from "@/modulos/pesquisa/components/acompanhado-card"
import {
  FiltroEtiquetas,
  VazioDaEtiqueta,
} from "@/modulos/pesquisa/components/filtro-etiquetas"
import { PerfilCard } from "@/modulos/pesquisa/components/perfil-card"
import { api } from "@/lib/api"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { usePerfis } from "@/modulos/pesquisa/lib/queries"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

function Aviso({
  icone,
  children,
}: {
  icone: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-accent/40 p-4 text-sm leading-relaxed text-muted-foreground">
      <span className="mt-0.5 shrink-0 text-brand-soft">{icone}</span>
      <div>{children}</div>
    </div>
  )
}

export function Organico() {
  const { etiqueta, definir } = useFiltroDeEtiqueta()
  const { data, isLoading } = usePerfis(etiqueta)
  const { data: chaves } = useQuery({
    queryKey: ["chaves"],
    queryFn: () => api.listarChaves(),
    retry: false,
  })
  const apify =
    chaves?.find((c) => c.provedor === "apify")?.configurada ?? false

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.organico")}
        titulo={t("pesquisa.organico.titulo")}
        descricao={t("pesquisa.organico.descricao")}
        acao={
          <AnalisarDialog
            habilitado={apify && !data?.servidorFora}
            motivoDesabilitado={
              data?.servidorFora
                ? t("pesquisa.organico.servidorDesligado")
                : t("pesquisa.organico.configurarApify")
            }
          />
        }
      />

      {data?.servidorFora && (
        <Aviso icone={<ServerOff className="size-4" />}>
          <Trans
            chave="pesquisa.organico.avisoServidor"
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
            chave="pesquisa.organico.avisoDemo"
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

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[190px] rounded-xl" />
          ))}
        </div>
      ) : etiqueta &&
        data &&
        !data.modoDemo &&
        data.acompanhados.length === 0 ? (
        <VazioDaEtiqueta aoLimpar={() => definir(null)} />
      ) : (
        <motion.div
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {data?.modoDemo
            ? data.perfis.map((p) => <PerfilCard key={p.id} perfil={p} />)
            : data?.acompanhados.map((a) => (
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
