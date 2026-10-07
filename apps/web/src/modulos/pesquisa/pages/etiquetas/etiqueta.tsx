import { useState, type ReactNode } from "react"
import { Link, useParams } from "react-router"
import {
  ArrowLeft,
  Building2,
  Check,
  Eye,
  EyeOff,
  Merge,
  Pencil,
  SearchX,
  ServerOff,
  Tags,
  UserRound,
  X,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { EmptyState } from "@/components/empty-state"
import { Segmentado } from "@/components/segmentado"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ErroApi } from "@/lib/api"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Encaixe } from "@/registro-modulos"
import { temModulo } from "@/registro-modulos"
import {
  mensagemDeErro,
  useTentarDeNovoSeForaDoAr,
} from "@/modulos/pesquisa/components/anuncios-util"
import { EtiquetaJuntarDialog } from "@/modulos/pesquisa/components/etiqueta-juntar-dialog"
import {
  SecaoAnunciosDele,
  SecaoBuscas,
  SecaoPaginasDele,
  SecaoCriativos,
  SecaoOrganico,
  SecaoPedidos,
} from "@/modulos/pesquisa/components/etiqueta-secoes"
import { EtiquetaEstrela } from "@/modulos/pesquisa/components/etiqueta-estrela"
import { IconeDeTipo } from "@/modulos/pesquisa/components/etiqueta-tipo"
import { EstadoVazio } from "@/modulos/pesquisa/components/pedido-estado"
import {
  useAlternarFavorita,
  useEditarEtiqueta,
  useEtiqueta,
} from "@/modulos/pesquisa/lib/queries"
import type { Etiqueta, TipoDeEtiqueta } from "@/modulos/pesquisa/lib/types"

const TAMANHO_MAXIMO_DO_NOME = 80

const Voltar = () => (
  <Link
    to="/etiquetas"
    className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
  >
    <ArrowLeft className="size-4" />
    {t("pesquisa.etiquetas.pagina.voltar")}
  </Link>
)

/**
 * O nome no alto da página. O lápis troca o nome por um campo: Enter ou o botão de confirmar salva, Esc cancela.
 * `depoisDoNome` (a estrela) fica ao lado do nome e some enquanto o campo está aberto.
 */
function NomeEditavel({
  etiqueta,
  editar,
  editando,
  aoEditar: setEditando,
  depoisDoNome,
}: {
  etiqueta: Etiqueta
  editar: ReturnType<typeof useEditarEtiqueta>
  editando: boolean
  aoEditar: (editando: boolean) => void
  depoisDoNome?: ReactNode
}) {
  const [rascunho, setRascunho] = useState(etiqueta.nome)
  const limpo = rascunho.trim()
  const valido = limpo.length > 0 && limpo.length <= TAMANHO_MAXIMO_DO_NOME

  function abrir() {
    setRascunho(etiqueta.nome)
    editar.reset()
    setEditando(true)
  }

  function salvar() {
    if (!valido) return
    if (limpo === etiqueta.nome) {
      setEditando(false)
      return
    }
    editar.mutate({ nome: limpo }, { onSuccess: () => setEditando(false) })
  }

  if (!editando) {
    return (
      <div className="flex min-w-0 items-center gap-1.5">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words sm:text-3xl">
          {etiqueta.nome}
        </h1>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          title={t("pesquisa.etiquetas.pagina.renomear")}
          aria-label={t("pesquisa.etiquetas.pagina.renomear")}
          onClick={abrir}
          className="shrink-0 text-muted-foreground"
        >
          <Pencil />
        </Button>
        {depoisDoNome}
      </div>
    )
  }

  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(ev) => {
        ev.preventDefault()
        salvar()
      }}
    >
      <Input
        autoFocus
        value={rascunho}
        onChange={(ev) => setRascunho(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === "Escape") setEditando(false)
        }}
        maxLength={TAMANHO_MAXIMO_DO_NOME}
        aria-label={t("pesquisa.etiquetas.pagina.nomeCampo")}
        disabled={editar.isPending}
        className="h-10 min-w-0 flex-1 text-lg sm:max-w-md"
      />
      <Button
        type="submit"
        size="icon-lg"
        title={t("pesquisa.etiquetas.pagina.salvarNome")}
        aria-label={t("pesquisa.etiquetas.pagina.salvarNome")}
        disabled={!valido || editar.isPending}
      >
        <Check />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        title={t("pesquisa.etiquetas.pagina.cancelarNome")}
        aria-label={t("pesquisa.etiquetas.pagina.cancelarNome")}
        disabled={editar.isPending}
        onClick={() => setEditando(false)}
      >
        <X />
      </Button>
    </form>
  )
}

function Carregando() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-5 w-44" />
      <Skeleton className="h-16 w-full max-w-md" />
      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-[150px] rounded-xl" />
        ))}
      </div>
    </div>
  )
}

function Erro({ erro }: { erro: unknown }) {
  const { fora, texto } = mensagemDeErro(erro)
  const naoAchou = erro instanceof ErroApi && erro.status === 404
  return (
    <div className="space-y-6">
      <Voltar />
      <EmptyState
        icone={
          fora ? (
            <ServerOff className="size-5" />
          ) : (
            <SearchX className="size-5" />
          )
        }
        titulo={
          fora
            ? t("pesquisa.comum.servidorDesligado")
            : naoAchou
              ? t("pesquisa.etiquetas.pagina.naoEncontrada")
              : t("pesquisa.etiquetas.pagina.erroAbrir")
        }
        texto={naoAchou ? t("pesquisa.etiquetas.pagina.naoExiste") : texto}
      />
    </div>
  )
}

/** Uma pessoa ou um negócio: o nome, o tipo, as ações (juntar, ocultar) e tudo o que há dela, tela por tela. */
export function EtiquetaPage() {
  const { id = "" } = useParams()
  const { data: etiqueta, error, isError, refetch } = useEtiqueta(id)
  const editar = useEditarEtiqueta(id)
  const favoritar = useAlternarFavorita(id)
  const [juntando, setJuntando] = useState(false)
  const [renomeando, setRenomeando] = useState(false)
  useTentarDeNovoSeForaDoAr(error, refetch)

  if (!etiqueta) return isError ? <Erro erro={error} /> : <Carregando />

  const { contagens } = etiqueta
  const gravando = editar.isPending || favoritar.isPending
  // Um favorito nunca fica oculto: para ocultar, primeiro se tira a estrela. Mostrar uma oculta sempre pode.
  const favoritaNaoOculta = etiqueta.favorita && !etiqueta.oculta
  const comCriativos = temModulo("criacao") && contagens.criativos > 0
  const semNada =
    contagens.organico +
      contagens.anuncios +
      contagens.concorrentes +
      contagens.buscas ===
      0 && !comCriativos

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <Voltar />
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft">
            <IconeDeTipo tipo={etiqueta.tipo} className="size-7" />
          </span>
          {/* Com o campo de nome aberto a coluna ganha uma largura mínima: os botões da direita descem em vez de espremê-lo. */}
          <div
            className={cn(
              "flex-1 space-y-1",
              renomeando ? "min-w-[min(100%,16rem)]" : "min-w-0"
            )}
          >
            <p className="eyebrow">{t("pesquisa.etiquetas.pagina.eyebrow")}</p>
            <NomeEditavel
              etiqueta={etiqueta}
              editar={editar}
              editando={renomeando}
              aoEditar={setRenomeando}
              depoisDoNome={
                <EtiquetaEstrela
                  nome={etiqueta.nome}
                  favorita={etiqueta.favorita}
                  pendente={favoritar.isPending}
                  aoAlternar={() => favoritar.mutate(etiqueta)}
                  tamanho="cabecalho"
                />
              }
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-2"
              onClick={() => setJuntando(true)}
              aria-haspopup="dialog"
            >
              <Merge className="size-4" />
              {t("pesquisa.etiquetas.pagina.juntar")}
            </Button>
            {/* Botão desabilitado não recebe o mouse: o span é quem mostra o motivo. */}
            <span
              className="inline-flex"
              title={
                favoritaNaoOculta
                  ? t("pesquisa.etiquetas.pagina.favoritaNaoOculta")
                  : undefined
              }
            >
              <Button
                type="button"
                variant="outline"
                className="h-9 gap-2"
                disabled={gravando || favoritaNaoOculta}
                title={
                  etiqueta.oculta
                    ? t("pesquisa.etiquetas.pagina.mostrarDica")
                    : t("pesquisa.etiquetas.pagina.ocultarDica")
                }
                onClick={() => editar.mutate({ oculta: !etiqueta.oculta })}
              >
                {etiqueta.oculta ? (
                  <Eye className="size-4" />
                ) : (
                  <EyeOff className="size-4" />
                )}
                {etiqueta.oculta
                  ? t("pesquisa.etiquetas.pagina.mostrar")
                  : t("pesquisa.etiquetas.pagina.ocultar")}
              </Button>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="eyebrow">{t("pesquisa.etiquetas.pagina.tipo")}</p>
          <Segmentado<TipoDeEtiqueta | "">
            rotulo={t("pesquisa.etiquetas.pagina.tipo")}
            valor={etiqueta.tipo ?? ""}
            opcoes={[
              {
                valor: "pessoa",
                texto: t("pesquisa.etiquetas.tipo.pessoa"),
                icone: UserRound,
              },
              {
                valor: "negocio",
                texto: t("pesquisa.etiquetas.tipo.negocio"),
                icone: Building2,
              },
            ]}
            aoMudar={(v) => {
              if (v) editar.mutate({ tipo: v })
            }}
            desabilitado={editar.isPending}
          />
          <p className="text-sm text-muted-foreground">
            {etiqueta.tipo
              ? t("pesquisa.etiquetas.pagina.tipoDica")
              : t("pesquisa.etiquetas.pagina.semTipoDica")}
          </p>
        </div>

        {editar.isError && (
          <p role="alert" className="text-sm text-destructive">
            {editar.error.message}
          </p>
        )}
        {favoritar.isError && (
          <p role="alert" className="text-sm text-destructive">
            {favoritar.error.message}
          </p>
        )}
      </div>

      {etiqueta.oculta && (
        <Aviso icone={<EyeOff className="size-4" />}>
          <b className="font-medium text-foreground">
            {t("pesquisa.etiquetas.pagina.ocultaTitulo")}
          </b>{" "}
          {t("pesquisa.etiquetas.pagina.ocultaTexto")}
        </Aviso>
      )}

      {semNada ? (
        <EstadoVazio
          icone={<Tags className="size-5" />}
          titulo={t("pesquisa.etiquetas.pagina.semItensTitulo")}
          texto={t("pesquisa.etiquetas.pagina.semItensTexto")}
        />
      ) : (
        <>
          {contagens.organico > 0 && <SecaoOrganico etiqueta={etiqueta.id} />}
          <Encaixe nome="pesquisa:etiqueta-blocos" props={{ etiquetaId: etiqueta.id }} />
          {contagens.anuncios > 0 && <SecaoAnunciosDele etiqueta={etiqueta.id} />}
          {contagens.paginas > 0 && <SecaoPaginasDele etiqueta={etiqueta.id} />}
          {contagens.anuncios > 0 && (
            <SecaoPedidos etiqueta={etiqueta.id} tipo="palavra" />
          )}
          {contagens.concorrentes > 0 && (
            <SecaoPedidos etiqueta={etiqueta.id} tipo="site" />
          )}
          {contagens.buscas > 0 && <SecaoBuscas etiqueta={etiqueta.id} />}
          {comCriativos && (
            <SecaoCriativos
              etiqueta={etiqueta.id}
              quantos={contagens.criativos}
            />
          )}
        </>
      )}

      <EtiquetaJuntarDialog
        origem={etiqueta}
        aberto={juntando}
        aoMudar={setJuntando}
      />
    </div>
  )
}
