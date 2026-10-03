import { useQuery } from "@tanstack/react-query"
import { motion } from "motion/react"
import { Info, ServerOff } from "lucide-react"
import { Link } from "react-router"
import { Skeleton } from "@/components/ui/skeleton"
import { AnalisarDialog } from "@/components/analisar-dialog"
import { PageHeader } from "@/components/page-header"
import { PerfilCard } from "@/components/perfil-card"
import { api } from "@/lib/api"
import { usePerfis } from "@/lib/queries"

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
  const { data, isLoading } = usePerfis()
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
        eyebrow="Orgânico"
        titulo="O que funciona nos perfis que você acompanha"
        descricao="Cada perfil é lido por inteiro: fala, imagem, texto e formato. Você vê o mix de conteúdo, o que puxa a nota para cima e como cada publicação é construída."
        acao={
          <AnalisarDialog
            habilitado={apify && !data?.servidorFora}
            motivoDesabilitado={
              data?.servidorFora
                ? "O servidor está desligado"
                : "Primeiro configure a chave do Apify, em Configurações"
            }
          />
        }
      />

      {data?.servidorFora && (
        <Aviso icone={<ServerOff className="size-4" />}>
          O servidor está desligado, então estou mostrando só os exemplos. Para
          ligar tudo, rode{" "}
          <code className="rounded bg-background/60 px-1.5 py-0.5 text-foreground">
            pnpm dev:all
          </code>{" "}
          na pasta do projeto.
        </Aviso>
      )}
      {data?.modoDemo && !data.servidorFora && (
        <Aviso icone={<Info className="size-4" />}>
          Você ainda não tem perfis analisados. Estes são exemplos, com dados
          fictícios.{" "}
          <Link
            to="/config"
            className="text-foreground underline underline-offset-4"
          >
            Configure suas chaves
          </Link>{" "}
          para começar com perfis de verdade.
        </Aviso>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[190px] rounded-xl" />
          ))}
        </div>
      ) : (
        <motion.div
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {data?.perfis.map((p) => (
            <PerfilCard key={p.id} perfil={p} />
          ))}
        </motion.div>
      )}
    </div>
  )
}
