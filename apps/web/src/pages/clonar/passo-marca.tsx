import { useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, LoaderCircle, Trash2, Upload } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Campo } from "@/components/campo"
import { EditorDeCores, HEX } from "@/components/campo-cor"
import { NOME_TIPO } from "@/components/materiais-marca"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { api } from "@/lib/api"
import type { Clone, Marca, TipoMaterial } from "@/lib/types"
import { Info } from "lucide-react"

const NOVA = "nova"

function FormularioMarca({
  marca,
  materiais,
  publicacaoId,
  aoTrocar,
  aoCriarClone,
}: {
  marca: Marca | null
  /** Lista viva dos materiais: muda ao enviar ou apagar sem recarregar o que a pessoa já digitou. */
  materiais: Marca["materiais"]
  publicacaoId: string
  aoTrocar: (id: string) => void
  aoCriarClone: (c: Clone) => void
}) {
  const cliente = useQueryClient()
  const [nome, setNome] = useState(marca?.nome ?? "")
  const [oQueVende, setOQueVende] = useState(marca?.oQueVende ?? "")
  const [publico, setPublico] = useState(marca?.publico ?? "")
  const [oferta, setOferta] = useState(marca?.oferta ?? "")
  const [tom, setTom] = useState(marca?.tom ?? "")
  const [cores, setCores] = useState<string[]>(marca?.cores ?? [])
  const [tipoNovo, setTipoNovo] = useState<TipoMaterial>("logo")
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)

  const dados = { nome: nome.trim(), oQueVende, publico, oferta, tom, cores }
  const coresInvalidas = cores.some((c) => !HEX.test(c))
  const atualizarListas = (id: string) => {
    void cliente.invalidateQueries({ queryKey: ["marcas"] })
    void cliente.invalidateQueries({ queryKey: ["marca", id] })
  }

  const salvar = useMutation({
    mutationFn: () =>
      marca ? api.atualizarMarca(marca.id, dados) : api.criarMarca(dados),
    onSuccess: (m) => {
      setErro(null)
      setAviso("Marca salva. Ela fica na lista para os próximos clones.")
      atualizarListas(m.id)
      if (!marca) aoTrocar(m.id)
    },
    onError: (e) => setErro(e.message),
  })

  const continuar = useMutation({
    mutationFn: async () => {
      const m = marca
        ? await api.atualizarMarca(marca.id, dados)
        : await api.criarMarca(dados)
      atualizarListas(m.id)
      return api.criarClone(publicacaoId, m.id)
    },
    onSuccess: (c) => aoCriarClone(c),
    onError: (e) => setErro(e.message),
  })

  const enviar = useMutation({
    mutationFn: (f: File) => api.enviarMaterial(marca!.id, f, tipoNovo),
    onSuccess: () => {
      setErro(null)
      atualizarListas(marca!.id)
      if (arquivo.current) arquivo.current.value = ""
    },
    onError: (e) => setErro(e.message),
  })

  const apagarMaterial = useMutation({
    mutationFn: (id: string) => api.apagarMaterial(id),
    onSuccess: () => atualizarListas(marca!.id),
  })

  const apagarMarca = useMutation({
    mutationFn: () => api.apagarMarca(marca!.id),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["marcas"] })
      aoTrocar(NOVA)
    },
    onError: (e) => setErro(e.message),
  })

  const ocupado = salvar.isPending || continuar.isPending
  const podeContinuar = nome.trim().length > 0 && !ocupado && !coresInvalidas

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <Campo id="m-nome" rotulo="Nome da marca">
          <Input
            id="m-nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Torra Norte"
          />
        </Campo>
        <Campo id="m-vende" rotulo="O que vende">
          <Textarea
            id="m-vende"
            rows={2}
            value={oQueVende}
            onChange={(e) => setOQueVende(e.target.value)}
          />
        </Campo>
        <Campo id="m-publico" rotulo="Para quem">
          <Input
            id="m-publico"
            value={publico}
            onChange={(e) => setPublico(e.target.value)}
          />
        </Campo>
        <Campo id="m-oferta" rotulo="Oferta de agora">
          <Input
            id="m-oferta"
            value={oferta}
            onChange={(e) => setOferta(e.target.value)}
            placeholder="20% off na primeira caixa"
          />
        </Campo>
        <Campo id="m-tom" rotulo="Tom de voz">
          <Input
            id="m-tom"
            value={tom}
            onChange={(e) => setTom(e.target.value)}
            placeholder="Direto, amigo, sem jargão"
          />
        </Campo>
      </div>

      <div className="space-y-5">
        <EditorDeCores cores={cores} aoMudar={setCores} />

        <div className="space-y-2">
          <span className="text-xs text-muted-foreground">
            Materiais que entram nas imagens
          </span>
          {!marca ? (
            <p className="text-sm text-muted-foreground">
              Salve a marca para enviar logo e fotos.
            </p>
          ) : (
            <>
              {materiais.length > 0 && (
                <ul className="flex flex-wrap gap-3">
                  {materiais.map((m) => (
                    <li key={m.id} className="w-24 space-y-1">
                      <img
                        src={`/api/materiais/${m.id}/arquivo`}
                        alt={m.nome}
                        className="aspect-square w-full rounded-md border bg-card object-contain"
                      />
                      <p
                        className="truncate text-[11px] text-muted-foreground"
                        title={m.nome}
                      >
                        {NOME_TIPO[m.tipo]} · {m.nome}
                      </p>
                      <button
                        type="button"
                        onClick={() => apagarMaterial.mutate(m.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                        aria-label={`Apagar ${m.nome}`}
                      >
                        <Trash2 className="size-3" />
                        apagar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={tipoNovo}
                  onValueChange={(v) => setTipoNovo(v as TipoMaterial)}
                >
                  <SelectTrigger
                    className="w-[130px]"
                    aria-label="Tipo do material"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(NOME_TIPO) as TipoMaterial[]).map((t) => (
                      <SelectItem key={t} value={t}>
                        {NOME_TIPO[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <input
                  ref={arquivo}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  id="m-arquivo"
                  onChange={(e) =>
                    e.target.files?.[0] && enviar.mutate(e.target.files[0])
                  }
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={enviar.isPending}
                  onClick={() => arquivo.current?.click()}
                  className="gap-2"
                >
                  {enviar.isPending ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Upload className="size-4" />
                  )}
                  Enviar imagem
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                JPEG, PNG ou WebP, até 15 MB. Ficam só no seu computador.
              </p>
            </>
          )}
        </div>

        <Aviso icone={<Info className="size-4" />}>
          O app não inventa rosto, resultado nem preço. Se o material não
          existe, a imagem sai sem a informação e você completa.
        </Aviso>
      </div>

      <div className="space-y-3 lg:col-span-2">
        {coresInvalidas && (
          <p role="alert" className="text-sm text-destructive">
            Alguma cor está fora do formato. Use #RRGGBB, como #286EEA.
          </p>
        )}
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        {aviso && !erro && (
          <p role="status" className="text-sm text-ok">
            {aviso}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => continuar.mutate()}
            disabled={!podeContinuar}
            className="gap-2"
          >
            {continuar.isPending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <ArrowRight className="size-4" />
            )}
            {continuar.isPending
              ? "Montando a sugestão de textos"
              : "Continuar"}
          </Button>
          <Button
            variant="outline"
            onClick={() => salvar.mutate()}
            disabled={!podeContinuar}
          >
            {salvar.isPending ? "Salvando" : "Só salvar a marca"}
          </Button>
          {marca && (
            <Button
              variant="ghost"
              onClick={() => apagarMarca.mutate()}
              disabled={apagarMarca.isPending}
              className="ml-auto gap-2 text-muted-foreground"
            >
              <Trash2 className="size-4" />
              Apagar marca
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export function PassoMarca({
  publicacaoId,
  aoCriarClone,
}: {
  publicacaoId: string
  aoCriarClone: (c: Clone) => void
}) {
  const marcas = useQuery({
    queryKey: ["marcas"],
    queryFn: () => api.listarMarcas(),
  })
  const [escolha, setEscolha] = useState<string | null>(null)
  // Sem escolha ainda, abre a primeira marca salva (ou o formulário em branco, se não houver nenhuma).
  const selecionada = escolha ?? marcas.data?.[0]?.id ?? NOVA
  const detalhe = useQuery({
    queryKey: ["marca", selecionada],
    queryFn: () => api.obterMarca(selecionada),
    enabled: selecionada !== NOVA && marcas.isSuccess,
  })

  if (marcas.isLoading) return <Skeleton className="h-72 w-full rounded-xl" />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">Marca</span>
        <Select value={selecionada} onValueChange={setEscolha}>
          <SelectTrigger className="w-[260px]" aria-label="Escolher marca">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {marcas.data?.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.nome}
              </SelectItem>
            ))}
            <SelectItem value={NOVA}>Nova marca</SelectItem>
          </SelectContent>
        </Select>
        {marcas.data && marcas.data.length > 0 && (
          <span className="text-xs text-muted-foreground">
            As marcas ficam salvas para os próximos clones.
          </span>
        )}
      </div>

      {selecionada === NOVA ? (
        <FormularioMarca
          key={NOVA}
          marca={null}
          materiais={[]}
          publicacaoId={publicacaoId}
          aoTrocar={setEscolha}
          aoCriarClone={aoCriarClone}
        />
      ) : detalhe.data ? (
        <FormularioMarca
          key={detalhe.data.id}
          marca={detalhe.data}
          materiais={detalhe.data.materiais}
          publicacaoId={publicacaoId}
          aoTrocar={setEscolha}
          aoCriarClone={aoCriarClone}
        />
      ) : (
        <Skeleton className="h-72 w-full rounded-xl" />
      )}
    </div>
  )
}
