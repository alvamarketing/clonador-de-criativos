import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { TriangleAlert, X } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { MarcaForm } from "@/components/marca-form"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { api } from "@/lib/api"
import type { Marca } from "@/lib/types"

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
    queryFn: () => api.obterMarca(id),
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
  oQueFaz,
  aoDescartar,
  aoContinuar,
}: {
  oQueFaz: string
  aoDescartar: () => void
  aoContinuar: () => void
}) {
  return (
    <Aviso tom="atencao" icone={<TriangleAlert className="size-4" />}>
      <p className="font-medium">Descartar alterações?</p>
      <p className="mt-0.5">
        Você mudou esta marca e ainda não salvou. {oQueFaz} agora descarta essas
        mudanças.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={aoDescartar}
        >
          Descartar
        </Button>
        {/* Foco aqui: Enter ou Esc de novo nunca joga o trabalho fora sem querer. */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          autoFocus
          onClick={aoContinuar}
        >
          Continuar editando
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
  /** Quando há alteração pendente e a pessoa tentou sair: o que a saída faria ("Fechar o painel", "Abrir “X”"). */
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
      {/* O botão de fechar padrão é em inglês: este painel traz o seu, em português. */}
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
      >
        <SheetHeader className="gap-3 border-b p-5 pr-14 sm:pl-6">
          <div className="space-y-1">
            <SheetTitle className="truncate text-xl">
              {nova ? "Nova marca" : (nomeNaLista ?? ultimoNome ?? "Marca")}
            </SheetTitle>
            <SheetDescription>
              {nova
                ? "Preencha os dados. Depois de salvar, você envia o logo e as fotos."
                : "Mude os dados, as cores e os materiais desta marca."}
            </SheetDescription>
            {recado && (
              <p role="status" className="text-sm text-ok">
                {recado}
              </p>
            )}
          </div>
          {descarte && (
            <ConfirmaDescarte
              oQueFaz={descarte}
              aoDescartar={aoDescartar}
              aoContinuar={aoContinuar}
            />
          )}
        </SheetHeader>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title="Fechar"
          aria-label="Fechar"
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
