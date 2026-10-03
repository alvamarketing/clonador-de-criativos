import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { TriangleAlert, X } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { MarcaForm } from "./marca-form"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import type { Marca } from "@/modulos/criacao/lib/types"

/** Valor de destino para a marca que ainda não foi criada. */
export const NOVA = "nova"

/** Busca a marca inteira (com os materiais) e mostra o formulário. */
function EditorDaMarca({
  id,
  aoApagar,
  aoMudarSujo,
}: {
  id: string
  aoApagar: (m: Marca) => void
  aoMudarSujo: (sujo: boolean) => void
}) {
  const detalhe = useQuery({
    queryKey: ["marca", id],
    queryFn: () => apiCriacao.obterMarca(id),
  })
  if (detalhe.isError)
    return (
      <ErroDeCarga
        erro={detalhe.error}
        aoTentar={() => void detalhe.refetch()}
      />
    )
  if (!detalhe.data) return <Skeleton className="h-96 w-full rounded-xl" />
  return (
    <MarcaForm
      marca={detalhe.data}
      materiais={detalhe.data.materiais}
      aoCriar={() => undefined}
      aoApagar={aoApagar}
      aoMudarSujo={aoMudarSujo}
    />
  )
}

/** Pergunta, dentro do painel, se a pessoa quer perder o que ainda não salvou. */
function ConfirmaDescarte({
  explicacao,
  aoDescartar,
  aoContinuar,
}: {
  explicacao: string
  aoDescartar: () => void
  aoContinuar: () => void
}) {
  return (
    <Aviso tom="atencao" icone={<TriangleAlert className="size-4" />}>
      <p className="font-medium">{t("criacao.painel.descartarTitulo")}</p>
      <p className="mt-0.5">{explicacao}</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={aoDescartar}
        >
          {t("criacao.painel.descartar")}
        </Button>
        {/* Foco aqui: Enter ou Esc de novo nunca joga o trabalho fora sem querer. */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          autoFocus
          onClick={aoContinuar}
        >
          {t("criacao.painel.continuarEditando")}
        </Button>
      </div>
    </Aviso>
  )
}

/**
 * Painel lateral com tudo o que dá para mudar em uma marca: dados, cores, materiais e apagar.
 * `destino` é o id da marca ou `NOVA`. Quem usa guarda o estado de aberto e das alterações pendentes.
 */
export function MarcaPainel({
  aberto,
  destino,
  nomeNaLista,
  recado,
  descarte,
  aoPedirFechar,
  aoDescartar,
  aoContinuar,
  aoCriar,
  aoApagar,
  aoMudarSujo,
}: {
  aberto: boolean
  destino: string
  /** Nome da marca como está na lista. Some quando ela é apagada. */
  nomeNaLista: string | undefined
  recado: string | null
  /** Quando há alteração pendente e a pessoa tentou sair: a frase pronta que explica o que a saída faria. */
  descarte: string | null
  aoPedirFechar: () => void
  aoDescartar: () => void
  aoContinuar: () => void
  aoCriar: (m: Marca) => void
  aoApagar: (m: Marca) => void
  aoMudarSujo: (sujo: boolean) => void
}) {
  // Ao apagar, a marca sai da lista antes de o painel terminar de fechar. Guarda o último nome para o título não piscar.
  const [ultimoNome, setUltimoNome] = useState(nomeNaLista)
  if (nomeNaLista && nomeNaLista !== ultimoNome) setUltimoNome(nomeNaLista)
  const nova = destino === NOVA

  return (
    <Sheet open={aberto} onOpenChange={(abrir) => !abrir && aoPedirFechar()}>
      {/* O botão de fechar padrão é em inglês: este painel traz o seu, no idioma do app. */}
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
      >
        <SheetHeader className="gap-3 border-b p-5 pr-14 sm:pl-6">
          <div className="space-y-1">
            <SheetTitle className="truncate text-xl">
              {nova
                ? t("criacao.marcas.nova")
                : (nomeNaLista ?? ultimoNome ?? t("criacao.comum.marca"))}
            </SheetTitle>
            <SheetDescription>
              {nova
                ? t("criacao.painel.descricaoNova")
                : t("criacao.painel.descricaoEditar")}
            </SheetDescription>
            {recado && (
              <p role="status" className="text-sm text-ok">
                {recado}
              </p>
            )}
          </div>
          {descarte && (
            <ConfirmaDescarte
              explicacao={descarte}
              aoDescartar={aoDescartar}
              aoContinuar={aoContinuar}
            />
          )}
        </SheetHeader>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title={t("criacao.comum.fechar")}
          aria-label={t("criacao.comum.fechar")}
          onClick={aoPedirFechar}
          className="absolute top-3 right-3"
        >
          <X />
        </Button>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 pb-10 sm:px-6">
          {nova ? (
            <MarcaForm
              key={NOVA}
              marca={null}
              materiais={[]}
              aoCriar={aoCriar}
              aoApagar={() => undefined}
              aoMudarSujo={aoMudarSujo}
            />
          ) : (
            <EditorDaMarca
              key={destino}
              id={destino}
              aoApagar={aoApagar}
              aoMudarSujo={aoMudarSujo}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
