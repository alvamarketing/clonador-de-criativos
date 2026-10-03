import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams, useSearchParams } from "react-router"
import { ArrowLeft, SearchX } from "lucide-react"
import { EmptyState } from "@/components/empty-state"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { PassoCusto } from "./passo-custo"
import { PassoMarca } from "./passo-marca"
import { PassoReferencia } from "./passo-referencia"
import { PassoResultado } from "./passo-resultado"
import { PassoTextos } from "./passo-textos"

type Passo = "ref" | "marca" | "textos" | "custo" | "resultado"
/** `rotulo` é a chave do texto: quem desenha traduz na hora. */
const PASSOS: { id: Passo; rotulo: string }[] = [
  { id: "ref", rotulo: "criacao.clonar.passoRef" },
  { id: "marca", rotulo: "criacao.clonar.passoMarca" },
  { id: "textos", rotulo: "criacao.clonar.passoTextos" },
  { id: "custo", rotulo: "criacao.clonar.passoCusto" },
  { id: "resultado", rotulo: "criacao.clonar.passoResultado" },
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
    queryFn: () => apiPesquisa.obterPerfil(perfilId),
  })
  const cloneQ = useQuery({
    queryKey: ["clone", cloneId],
    queryFn: () => apiCriacao.obterClone(cloneId!),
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
        ? t("criacao.comum.voltar")
        : doAnunciante
          ? t("criacao.clonar.voltarAnuncios")
          : t("criacao.clonar.voltarPerfil")}
    </Link>
  )

  if (perfil.isError) {
    const fora = perfil.error instanceof ServidorFora
    return (
      <div className="space-y-6">
        {voltar}
        <EmptyState
          icone={<SearchX className="size-5" />}
          titulo={
            fora
              ? t("criacao.clonar.servidorFora")
              : t("criacao.clonar.perfilNaoEncontrado")
          }
          texto={
            fora
              ? t("criacao.clonar.servidorForaTexto")
              : t("criacao.clonar.perfilNaoExiste")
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
          titulo={t("criacao.clonar.naoPodeTitulo")}
          texto={
            perfil.data.exemplo
              ? t("criacao.clonar.exemploTexto")
              : t("criacao.clonar.publicacaoNaoEncontrada")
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

  const carrossel = pub.formato === "carrossel"
  const descricao = doAnunciante
    ? t(
        carrossel
          ? "criacao.clonar.descricaoCarrosselAnunciante"
          : "criacao.clonar.descricaoImagemAnunciante",
        { nome: perfil.data.nome }
      )
    : t(
        carrossel
          ? "criacao.clonar.descricaoCarrosselPerfil"
          : "criacao.clonar.descricaoImagemPerfil",
        { usuario: perfil.data.usuario }
      )

  return (
    <div className="space-y-6">
      {voltar}
      <PageHeader
        eyebrow={t("criacao.menu.grupo")}
        titulo={t("criacao.clonar.titulo")}
        descricao={descricao}
      />

      <nav aria-label={t("criacao.clonar.etapas")} className="flex flex-wrap items-center gap-1">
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
              {t(p.rotulo)}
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
