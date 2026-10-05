import { useMemo, useState } from "react"
import {
  Building2,
  ChevronDown,
  FilterX,
  Star,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Segmentado } from "@/components/segmentado"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ErroApi } from "@/lib/api"
import { localeAtual, t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  alternarEtiqueta,
  candidatasDaLista,
  CHIPS_VISIVEIS,
  contagemNaLista,
  ehIdDeEtiqueta,
  limitarChips,
  LIMITE_PARA_BUSCA,
  listaTemFavoritos,
  montarChips,
  repartirChips,
  temPessoasENegocios,
  type FiltroDeTipo,
  type ListaDeEtiquetas,
} from "@/modulos/pesquisa/lib/etiquetas"
import { useFiltroDeEtiqueta } from "@/modulos/pesquisa/lib/filtro-etiqueta"
import { useEtiqueta, useEtiquetas } from "@/modulos/pesquisa/lib/queries"
import type { Etiqueta } from "@/modulos/pesquisa/lib/types"
import { EstadoVazio } from "./pedido-estado"
import { IconeDeTipo } from "./etiqueta-tipo"

function Chip({
  etiqueta,
  quantos,
  ativa,
  aoClicar,
}: {
  etiqueta: Etiqueta
  quantos: number
  ativa: boolean
  aoClicar: () => void
}) {
  return (
    <li className="max-w-full">
      <button
        type="button"
        aria-pressed={ativa}
        title={
          ativa
            ? t("pesquisa.etiquetas.filtro.tirar")
            : t("pesquisa.etiquetas.filtro.so", { nome: etiqueta.nome })
        }
        onClick={aoClicar}
        className={cn(
          "inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          ativa
            ? "border-brand-soft/60 bg-brand/15 font-medium text-foreground"
            : "bg-accent/40 text-muted-foreground hover:bg-accent hover:text-foreground"
        )}
      >
        <IconeDeTipo tipo={etiqueta.tipo} className="size-3.5 shrink-0" />
        <span className="max-w-[14rem] min-w-0 truncate">{etiqueta.nome}</span>
        {etiqueta.favorita && (
          <>
            <Star
              className="size-3.5 shrink-0 fill-current text-warn"
              aria-hidden
            />
            <span className="sr-only">
              {t("pesquisa.etiquetas.selo.favorito")}
            </span>
          </>
        )}
        <span className="text-xs tabular-nums opacity-70">{quantos}</span>
        {ativa && <X className="size-3.5 shrink-0" aria-hidden />}
      </button>
    </li>
  )
}

function BotaoLimpar({
  aoLimpar,
  variante = "ghost",
}: {
  aoLimpar: () => void
  variante?: "ghost" | "outline"
}) {
  return (
    <Button
      type="button"
      variant={variante}
      size="sm"
      onClick={aoLimpar}
      className="h-9 gap-1.5"
    >
      <X />
      {t("pesquisa.etiquetas.filtro.limpar")}
    </Button>
  )
}

/** O botão que abre e fecha as etiquetas que não são favoritas. N é quantas ficam atrás dele. */
function BotaoOutros({
  quantos,
  aberto,
  aoAlternar,
}: {
  quantos: number
  aberto: boolean
  aoAlternar: () => void
}) {
  return (
    <li>
      <button
        type="button"
        aria-expanded={aberto}
        onClick={aoAlternar}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {t("pesquisa.etiquetas.filtro.outros", { n: quantos })}
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 transition-transform",
            aberto && "rotate-180"
          )}
          aria-hidden
        />
      </button>
    </li>
  )
}

/**
 * Barra de etiquetas no alto de uma lista: um chip por pessoa ou negócio que tem itens NESTA lista. O que está escolhido
 * mora na URL (?etiqueta=...). Clicar de novo no chip escolhido desmarca. Sem nenhuma etiqueta para a lista, não ocupa espaço.
 * Os favoritos vêm primeiro. Quando a lista tem algum favorito, os demais ficam atrás de "Outros (N)"; a escolhida aparece sempre.
 */
export function FiltroEtiquetas({ lista }: { lista: ListaDeEtiquetas }) {
  const { etiqueta: escolhidaId, definir } = useFiltroDeEtiqueta()
  const todas = useEtiquetas()
  const [tipo, setTipo] = useState<FiltroDeTipo>("todos")
  const [busca, setBusca] = useState("")
  const [mostrarTodas, setMostrarTodas] = useState(false)
  const [mostrarOutros, setMostrarOutros] = useState(false)

  const candidatas = useMemo(
    () => candidatasDaLista(todas.data ?? [], lista),
    [todas.data, lista]
  )

  // A escolhida pode não estar entre as visíveis (oculta, ou um id que não existe mais): o servidor diz qual dos dois.
  const daLista = escolhidaId
    ? todas.data?.find((e) => e.id === escolhidaId)
    : undefined
  const idValido = escolhidaId !== undefined && ehIdDeEtiqueta(escolhidaId)
  const extra = useEtiqueta(
    escolhidaId,
    idValido && todas.isSuccess && !daLista
  )
  const escolhida = daLista ?? extra.data
  const inexistente =
    escolhidaId !== undefined &&
    (!idValido ||
      (extra.error instanceof ErroApi &&
        (extra.error.status === 404 || extra.error.status === 400)))

  const comAsDuas = temPessoasENegocios(candidatas)
  const comBusca = candidatas.length > LIMITE_PARA_BUSCA
  const chips = montarChips({
    candidatas,
    lista,
    tipo: comAsDuas ? tipo : "todos",
    busca: comBusca ? busca : "",
    selecionada: escolhida,
    locale: localeAtual(),
  })
  const { visiveis: daBarra, outros } = repartirChips(chips, {
    temFavoritos: listaTemFavoritos(candidatas, escolhida),
    aberto: mostrarOutros,
    selecionadaId: escolhidaId,
  })
  const { visiveis, escondidas } = mostrarTodas
    ? { visiveis: daBarra, escondidas: 0 }
    : limitarChips(daBarra, CHIPS_VISIVEIS, escolhidaId)

  if (candidatas.length === 0 && !escolhidaId) return null

  return (
    <section
      aria-label={t("pesquisa.etiquetas.filtro.rotulo")}
      className="space-y-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="eyebrow">{t("pesquisa.etiquetas.filtro.titulo")}</p>
        {comAsDuas && (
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
        )}
        {comBusca && (
          <Input
            type="search"
            value={busca}
            onChange={(ev) => setBusca(ev.target.value)}
            placeholder={t("pesquisa.etiquetas.filtro.buscar")}
            aria-label={t("pesquisa.etiquetas.filtro.buscarRotulo")}
            autoComplete="off"
            className="h-9 w-full sm:w-64"
          />
        )}
        {/* Com a etiqueta escolhida na fila de chips, o próprio chip desmarca. Sem ela (ainda carregando, ou com erro), este botão limpa. */}
        {escolhidaId && !escolhida && !inexistente && (
          <BotaoLimpar aoLimpar={() => definir(null)} />
        )}
      </div>

      {inexistente && (
        <Aviso icone={<TriangleAlert className="size-4" />} tom="atencao">
          <p>{t("pesquisa.etiquetas.filtro.naoExiste")}</p>
          <div className="mt-2.5">
            <BotaoLimpar aoLimpar={() => definir(null)} variante="outline" />
          </div>
        </Aviso>
      )}

      {visiveis.length > 0 || outros > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {visiveis.map((e) => (
            <Chip
              key={e.id}
              etiqueta={e}
              quantos={contagemNaLista(e, lista)}
              ativa={e.id === escolhidaId}
              aoClicar={() => definir(alternarEtiqueta(escolhidaId, e.id))}
            />
          ))}
          {outros > 0 && (
            <BotaoOutros
              quantos={outros}
              aberto={mostrarOutros}
              aoAlternar={() => setMostrarOutros((aberto) => !aberto)}
            />
          )}
        </ul>
      ) : (
        candidatas.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("pesquisa.etiquetas.filtro.nenhuma")}
          </p>
        )
      )}

      {escondidas > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setMostrarTodas(true)}
          className="h-9 text-muted-foreground"
        >
          {t("pesquisa.etiquetas.filtro.mostrarMais", { n: escondidas })}
        </Button>
      )}
    </section>
  )
}

/** A lista ficou vazia por causa do filtro (e não porque ainda não há nada): diz isso e oferece limpar. */
export function VazioDaEtiqueta({ aoLimpar }: { aoLimpar: () => void }) {
  return (
    <EstadoVazio
      icone={<FilterX className="size-5" />}
      titulo={t("pesquisa.etiquetas.vazio.titulo")}
      texto={t("pesquisa.etiquetas.vazio.texto")}
      acao={
        <Button
          type="button"
          variant="outline"
          className="mt-2 gap-2"
          onClick={aoLimpar}
        >
          <X className="size-4" />
          {t("pesquisa.etiquetas.filtro.limpar")}
        </Button>
      }
    />
  )
}
