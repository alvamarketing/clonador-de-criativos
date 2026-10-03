import { useEffect, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { LoaderCircle, Trash2 } from "lucide-react"
import { Campo } from "@/components/campo"
import { EditorDeCores, HEX } from "@/components/campo-cor"
import { MateriaisMarca } from "@/components/materiais-marca"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { api } from "@/lib/api"
import type { Marca, MarcaResumo, Material } from "@/lib/types"

type DadosMarca = Omit<Marca, "id" | "materiais">

/**
 * Formulário de uma marca (ou de uma nova, com `marca` nulo). O estado nasce da marca e só muda pelo que a
 * pessoa digita: por isso quem usa troca a `key` ao trocar de marca.
 * `materiais` é a lista viva: muda ao enviar ou remover sem apagar o que já foi digitado.
 */
export function MarcaForm({
  marca,
  materiais,
  aoCriar,
  aoApagar,
  aoMudarSujo,
}: {
  marca: Marca | null
  materiais: Material[]
  aoCriar: (m: Marca) => void
  aoApagar: (m: Marca) => void
  /** Avisa quando há alteração que ainda não foi salva. */
  aoMudarSujo: (sujo: boolean) => void
}) {
  const cliente = useQueryClient()
  const [nome, setNome] = useState(marca?.nome ?? "")
  const [oQueVende, setOQueVende] = useState(marca?.oQueVende ?? "")
  const [publico, setPublico] = useState(marca?.publico ?? "")
  const [oferta, setOferta] = useState(marca?.oferta ?? "")
  const [tom, setTom] = useState(marca?.tom ?? "")
  const [cores, setCores] = useState<string[]>(marca?.cores ?? [])
  const [tentou, setTentou] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [confirmaApagar, setConfirmaApagar] = useState(false)

  const dados: DadosMarca = {
    nome: nome.trim(),
    oQueVende: oQueVende.trim(),
    publico: publico.trim(),
    oferta: oferta.trim(),
    tom: tom.trim(),
    cores,
  }
  const coresInvalidas = cores.some((c) => !HEX.test(c))
  const semNome = dados.nome.length === 0
  // Marca já salva: sujo é diferir do que está salvo. Marca nova: sujo é ter digitado alguma coisa.
  const sujo = marca
    ? dados.nome !== marca.nome ||
      dados.oQueVende !== marca.oQueVende ||
      dados.publico !== marca.publico ||
      dados.oferta !== marca.oferta ||
      dados.tom !== marca.tom ||
      cores.join("|") !== marca.cores.join("|")
    : !semNome ||
      dados.oQueVende !== "" ||
      dados.publico !== "" ||
      dados.oferta !== "" ||
      dados.tom !== "" ||
      cores.length > 0

  useEffect(() => {
    aoMudarSujo(sujo)
    return () => aoMudarSujo(false)
  }, [sujo, aoMudarSujo])

  const salvar = useMutation({
    mutationFn: (d: DadosMarca) =>
      marca ? api.atualizarMarca(marca.id, d) : api.criarMarca(d),
    onSuccess: (m) => {
      if (!marca) {
        // Entra na lista na hora, na ordem por nome, para a página já poder abri-la antes de a lista recarregar.
        cliente.setQueryData<MarcaResumo[]>(
          ["marcas"],
          (lista) =>
            lista &&
            [...lista, { ...m, materiais: 0, galeria: [] }].sort((a, b) =>
              a.nome.localeCompare(b.nome, "pt-BR")
            )
        )
      }
      void cliente.invalidateQueries({ queryKey: ["marcas"] })
      if (marca) {
        // A resposta de atualizar não traz os materiais: mescla só os campos da marca no que já está guardado.
        cliente.setQueryData<Marca>(
          ["marca", m.id],
          (antiga) =>
            antiga && {
              ...antiga,
              nome: m.nome,
              oQueVende: m.oQueVende,
              publico: m.publico,
              oferta: m.oferta,
              tom: m.tom,
              cores: m.cores,
            }
        )
        setSalvo(true)
      } else {
        cliente.setQueryData<Marca>(["marca", m.id], m)
        aoCriar(m)
      }
    },
  })

  const apagar = useMutation({
    mutationFn: () => api.apagarMarca(marca!.id),
    onSuccess: () => {
      // Sai da lista na hora: a página passa para outra marca sem tentar abrir esta de novo.
      cliente.setQueryData<MarcaResumo[]>(["marcas"], (lista) =>
        lista?.filter((x) => x.id !== marca!.id)
      )
      void cliente.invalidateQueries({ queryKey: ["marcas"] })
      aoApagar(marca!)
    },
    // O servidor diz o motivo (marca já usada em clones, por exemplo): a mensagem fica na tela e o botão volta ao normal.
    onError: () => setConfirmaApagar(false),
  })

  const ocupado = salvar.isPending || apagar.isPending

  return (
    <form
      className="space-y-6"
      onSubmit={(ev) => {
        ev.preventDefault()
        setTentou(true)
        setSalvo(false)
        if (semNome || coresInvalidas || ocupado || (marca && !sujo)) return
        salvar.mutate(dados)
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Campo
            id="marca-nome"
            rotulo="Nome da marca"
            erro={tentou && semNome ? "Dê um nome à marca." : null}
          >
            <Input
              id="marca-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Torra Norte"
              maxLength={80}
              aria-invalid={tentou && semNome}
              aria-describedby={
                tentou && semNome ? "marca-nome-erro" : undefined
              }
              disabled={ocupado}
            />
          </Campo>
        </div>
        <div className="sm:col-span-2">
          <Campo id="marca-vende" rotulo="O que vende">
            <Textarea
              id="marca-vende"
              rows={2}
              value={oQueVende}
              onChange={(e) => setOQueVende(e.target.value)}
              placeholder="Café especial torrado sob demanda"
              maxLength={400}
              disabled={ocupado}
            />
          </Campo>
        </div>
        <Campo id="marca-publico" rotulo="Para quem">
          <Input
            id="marca-publico"
            value={publico}
            onChange={(e) => setPublico(e.target.value)}
            placeholder="Quem gosta de café de verdade"
            maxLength={300}
            disabled={ocupado}
          />
        </Campo>
        <Campo id="marca-oferta" rotulo="Oferta de agora">
          <Input
            id="marca-oferta"
            value={oferta}
            onChange={(e) => setOferta(e.target.value)}
            placeholder="20% off na primeira caixa"
            maxLength={300}
            disabled={ocupado}
          />
        </Campo>
        <div className="sm:col-span-2">
          <Campo id="marca-tom" rotulo="Tom de voz">
            <Input
              id="marca-tom"
              value={tom}
              onChange={(e) => setTom(e.target.value)}
              placeholder="Direto, amigo, sem jargão"
              maxLength={200}
              disabled={ocupado}
            />
          </Campo>
        </div>
      </div>

      <EditorDeCores cores={cores} aoMudar={setCores} />

      <div className="space-y-3">
        {coresInvalidas && (
          <p role="alert" className="text-sm text-destructive">
            Alguma cor está fora do formato. Use #RRGGBB, como #286EEA.
          </p>
        )}
        {salvar.isError && (
          <p role="alert" className="text-sm text-destructive">
            {salvar.error.message}
          </p>
        )}
        {apagar.isError && (
          <p role="alert" className="text-sm text-destructive">
            {apagar.error.message}
          </p>
        )}
        {salvo && !sujo && (
          <p role="status" className="text-sm text-ok">
            Marca salva. Ela já aparece na hora de clonar.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            disabled={ocupado || coresInvalidas || (marca !== null && !sujo)}
            className="gap-2"
          >
            {salvar.isPending && (
              <LoaderCircle className="size-4 animate-spin" />
            )}
            {salvar.isPending ? "Salvando" : "Salvar marca"}
          </Button>
          {marca && sujo && (
            <span className="text-xs text-warn">Alterações não salvas</span>
          )}

          {marca && !confirmaApagar && (
            <Button
              type="button"
              variant="ghost"
              disabled={ocupado}
              onClick={() => {
                apagar.reset()
                setConfirmaApagar(true)
              }}
              className="ml-auto gap-2 text-muted-foreground"
            >
              <Trash2 className="size-4" />
              Apagar marca
            </Button>
          )}
        </div>

        {marca && confirmaApagar && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
            <p className="text-sm">
              {materiais.length > 0
                ? `Isso apaga a marca e os ${materiais.length} ${materiais.length === 1 ? "material" : "materiais"} dela.`
                : "Isso apaga a marca."}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <Button
                type="button"
                variant="destructive"
                disabled={apagar.isPending}
                onClick={() => apagar.mutate()}
                className="gap-2"
              >
                {apagar.isPending && (
                  <LoaderCircle className="size-4 animate-spin" />
                )}
                Confirmar remoção?
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={apagar.isPending}
                onClick={() => setConfirmaApagar(false)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="border-t pt-6">
        {marca ? (
          <MateriaisMarca marcaId={marca.id} materiais={materiais} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Crie a marca primeiro. Depois você envia o logo e as fotos dela
            aqui.
          </p>
        )}
      </div>
    </form>
  )
}
