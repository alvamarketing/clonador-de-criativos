import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams, useSearchParams } from "react-router"
import { ArrowLeft, SearchX } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { api, ServidorFora } from "@/lib/api"
import { cn } from "@/lib/utils"
import { PassoCusto } from "./passo-custo"
import { PassoMarca } from "./passo-marca"
import { PassoReferencia } from "./passo-referencia"
import { PassoResultado } from "./passo-resultado"
import { PassoTextos } from "./passo-textos"

type Passo = "ref" | "marca" | "textos" | "custo" | "resultado"
const PASSOS: { id: Passo; rotulo: string }[] = [
  { id: "ref", rotulo: "Referência" },
  { id: "marca", rotulo: "Sua marca" },
  { id: "textos", rotulo: "Textos" },
  { id: "custo", rotulo: "Custo" },
  { id: "resultado", rotulo: "Resultado" },
]
const ehPasso = (v: string | null): v is Passo => PASSOS.some((p) => p.id === v)

export function ClonarPage() {
  const { perfilId = "", publicacaoId = "" } = useParams()
  const [busca] = useSearchParams()
  const [cloneId, setCloneId] = useState<string | null>(busca.get("clone"))
  const [avisoPlano, setAvisoPlano] = useState<string | null>(null)
  const [passo, setPasso] = useState<Passo>(() => {
    const p = busca.get("passo")
    return ehPasso(p) ? p : busca.get("clone") ? "textos" : "ref"
  })

  const perfil = useQuery({
    queryKey: ["perfil", perfilId],
    queryFn: () => api.obterPerfil(perfilId),
  })
  const cloneQ = useQuery({
    queryKey: ["clone", cloneId],
    queryFn: () => api.obterClone(cloneId!),
    enabled: cloneId !== null,
    refetchInterval: (q) => (q.state.data?.status === "gerando" ? 3000 : false),
  })
  const clone = cloneQ.data
  const pub = perfil.data?.publicacoes.find((p) => p.id === publicacaoId)

  // `de` diz de onde a pessoa veio (um pedido de anúncios, por exemplo). Só aceita caminho interno do app.
  const de = busca.get("de")
  const origem = de && /^\/(?!\/)[\w\-/]*$/.test(de) ? de : null
  const doAnunciante = perfil.data?.plataforma === "meta_ads"
  const voltar = (
    <Link
      to={origem ?? (doAnunciante ? "/anuncios" : `/perfil/${perfilId}`)}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      {origem
        ? "Voltar"
        : doAnunciante
          ? "Voltar aos anúncios"
          : "Voltar ao perfil"}
    </Link>
  )

  if (perfil.isError) {
    const fora = perfil.error instanceof ServidorFora
    return (
      <div className="space-y-6">
        {voltar}
        <EmptyState
          icone={<SearchX className="size-5" />}
          titulo={fora ? "Servidor fora do ar" : "Perfil não encontrado"}
          texto={
            fora
              ? "Ele pode estar reiniciando. Tente de novo em instantes."
              : "Esse perfil não existe ou foi removido."
          }
        />
      </div>
    )
  }
  if (perfil.isLoading || !perfil.data)
    return <Skeleton className="h-96 w-full rounded-xl" />
  if (perfil.data.exemplo || !pub) {
    return (
      <div className="space-y-6">
        {voltar}
        <EmptyState
          icone={<SearchX className="size-5" />}
          titulo="Esta referência não pode ser clonada"
          texto={
            perfil.data.exemplo
              ? "Perfis de exemplo são fictícios. Analise um perfil de verdade para clonar."
              : "Não encontrei essa publicação no perfil."
          }
        />
      </div>
    )
  }

  const alcancaTextos = Boolean(clone)
  const alcancaResultado = Boolean(clone && clone.status !== "rascunho")
  const liberado = (id: Passo) =>
    id === "ref" ||
    id === "marca" ||
    (id === "resultado" ? alcancaResultado : alcancaTextos)

  return (
    <div className="space-y-6">
      {voltar}
      <PageHeader
        eyebrow="Criar"
        titulo="Clonar criativo"
        descricao={`Referência: ${pub.formato === "carrossel" ? "carrossel" : "imagem"} ${doAnunciante ? `do anunciante ${perfil.data.nome}` : `de @${perfil.data.usuario}`}. Você escolhe a marca, revê os textos e autoriza o gasto antes de qualquer imagem.`}
      />

      <nav aria-label="Etapas" className="flex flex-wrap items-center gap-1">
        {PASSOS.map((p, i) => (
          <span key={p.id} className="flex items-center gap-1">
            <button
              type="button"
              disabled={!liberado(p.id)}
              aria-current={passo === p.id}
              onClick={() => setPasso(p.id)}
              className={cn(
                "rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors enabled:hover:text-foreground disabled:opacity-45",
                passo === p.id && "bg-brand/15 text-brand-soft"
              )}
            >
              {p.rotulo}
            </button>
            {i < PASSOS.length - 1 && (
              <span className="h-px w-3 bg-border" aria-hidden />
            )}
          </span>
        ))}
      </nav>

      <div className="surface p-5 sm:p-6">
        {passo === "ref" && (
          <PassoReferencia
            pub={pub}
            perfilId={perfilId}
            aoUsar={() => setPasso("marca")}
          />
        )}
        {passo === "marca" && (
          <PassoMarca
            publicacaoId={publicacaoId}
            aoCriarClone={(c) => {
              setCloneId(c.id)
              setAvisoPlano(c.avisoPlano ?? null)
              setPasso("textos")
            }}
          />
        )}
        {passo === "textos" && clone && (
          <PassoTextos
            key={clone.atualizadoEm}
            clone={clone}
            pub={pub}
            aviso={avisoPlano}
            aoVoltar={() => setPasso("marca")}
            aoContinuar={() => setPasso("custo")}
          />
        )}
        {passo === "custo" && clone && (
          <PassoCusto
            clone={clone}
            aoVoltar={() => setPasso("textos")}
            aoGerar={() => setPasso("resultado")}
          />
        )}
        {passo === "resultado" && clone && (
          <PassoResultado
            clone={clone}
            pub={pub}
            aoVoltarAoCusto={() => setPasso("custo")}
          />
        )}
        {passo !== "ref" && passo !== "marca" && !clone && (
          <Skeleton className="h-72 w-full rounded-xl" />
        )}
      </div>
    </div>
  )
}
