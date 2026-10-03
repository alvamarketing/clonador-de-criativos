import { useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowRight, LoaderCircle, Trash2, Upload } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Campo } from "@/components/campo"
import { EditorDeCores, HEX } from "@/modulos/criacao/components/campo-cor"
import { nomeDoTipo, TIPOS } from "@/modulos/criacao/components/materiais-marca"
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
import { t } from "@/lib/i18n"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import type { Clone, Marca, TipoMaterial } from "@/modulos/criacao/lib/types"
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
      marca ? apiCriacao.atualizarMarca(marca.id, dados) : apiCriacao.criarMarca(dados),
    onSuccess: (m) => {
      setErro(null)
      setAviso(t("criacao.passoMarca.salva"))
      atualizarListas(m.id)
      if (!marca) aoTrocar(m.id)
    },
    onError: (e) => setErro(e.message),
  })

  const continuar = useMutation({
    mutationFn: async () => {
      const m = marca
        ? await apiCriacao.atualizarMarca(marca.id, dados)
        : await apiCriacao.criarMarca(dados)
      atualizarListas(m.id)
      return apiCriacao.criarClone(publicacaoId, m.id)
    },
    onSuccess: (c) => aoCriarClone(c),
    onError: (e) => setErro(e.message),
  })

  const enviar = useMutation({
    mutationFn: (f: File) => apiCriacao.enviarMaterial(marca!.id, f, tipoNovo),
    onSuccess: () => {
      setErro(null)
      atualizarListas(marca!.id)
      if (arquivo.current) arquivo.current.value = ""
    },
    onError: (e) => setErro(e.message),
  })

  const apagarMaterial = useMutation({
    mutationFn: (id: string) => apiCriacao.apagarMaterial(id),
    onSuccess: () => atualizarListas(marca!.id),
  })

  const apagarMarca = useMutation({
    mutationFn: () => apiCriacao.apagarMarca(marca!.id),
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
        <Campo id="m-nome" rotulo={t("criacao.marca.nome")}>
          <Input
            id="m-nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder={t("criacao.marca.nomeExemplo")}
          />
        </Campo>
        <Campo id="m-vende" rotulo={t("criacao.marca.oQueVende")}>
          <Textarea
            id="m-vende"
            rows={2}
            value={oQueVende}
            onChange={(e) => setOQueVende(e.target.value)}
          />
        </Campo>
        <Campo id="m-publico" rotulo={t("criacao.marca.publico")}>
          <Input
            id="m-publico"
            value={publico}
            onChange={(e) => setPublico(e.target.value)}
          />
        </Campo>
        <Campo id="m-oferta" rotulo={t("criacao.marca.oferta")}>
          <Input
            id="m-oferta"
            value={oferta}
            onChange={(e) => setOferta(e.target.value)}
            placeholder={t("criacao.marca.ofertaExemplo")}
          />
        </Campo>
        <Campo id="m-tom" rotulo={t("criacao.marca.tom")}>
          <Input
            id="m-tom"
            value={tom}
            onChange={(e) => setTom(e.target.value)}
            placeholder={t("criacao.marca.tomExemplo")}
          />
        </Campo>
      </div>

      <div className="space-y-5">
        <EditorDeCores cores={cores} aoMudar={setCores} />

        <div className="space-y-2">
          <span className="text-xs text-muted-foreground">
            {t("criacao.passoMarca.materiaisEntram")}
          </span>
          {!marca ? (
            <p className="text-sm text-muted-foreground">
              {t("criacao.passoMarca.salveParaEnviar")}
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
                        {nomeDoTipo(m.tipo)} · {m.nome}
                      </p>
                      <button
                        type="button"
                        onClick={() => apagarMaterial.mutate(m.id)}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                        aria-label={t("criacao.passoMarca.apagarMaterialN", { nome: m.nome })}
                      >
                        <Trash2 className="size-3" />
                        {t("criacao.passoMarca.apagarMaterial")}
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
                    aria-label={t("criacao.passoMarca.tipoAria")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS.map((tipo) => (
                      <SelectItem key={tipo} value={tipo}>
                        {nomeDoTipo(tipo)}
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
                  {t("criacao.passoMarca.enviarImagem")}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("criacao.passoMarca.formatos")}
              </p>
            </>
          )}
        </div>

        <Aviso icone={<Info className="size-4" />}>
          {t("criacao.passoMarca.aviso")}
        </Aviso>
      </div>

      <div className="space-y-3 lg:col-span-2">
        {coresInvalidas && (
          <p role="alert" className="text-sm text-destructive">
            {t("criacao.cor.invalida")}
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
              ? t("criacao.passoMarca.montando")
              : t("criacao.comum.continuar")}
          </Button>
          <Button
            variant="outline"
            onClick={() => salvar.mutate()}
            disabled={!podeContinuar}
          >
            {salvar.isPending
              ? t("criacao.comum.salvando")
              : t("criacao.passoMarca.soSalvar")}
          </Button>
          {marca && (
            <Button
              variant="ghost"
              onClick={() => apagarMarca.mutate()}
              disabled={apagarMarca.isPending}
              className="ml-auto gap-2 text-muted-foreground"
            >
              <Trash2 className="size-4" />
              {t("criacao.marca.apagar")}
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
    queryFn: () => apiCriacao.listarMarcas(),
  })
  const [escolha, setEscolha] = useState<string | null>(null)
  // Sem escolha ainda, abre a primeira marca salva (ou o formulário em branco, se não houver nenhuma).
  const selecionada = escolha ?? marcas.data?.[0]?.id ?? NOVA
  const detalhe = useQuery({
    queryKey: ["marca", selecionada],
    queryFn: () => apiCriacao.obterMarca(selecionada),
    enabled: selecionada !== NOVA && marcas.isSuccess,
  })

  if (marcas.isLoading) return <Skeleton className="h-72 w-full rounded-xl" />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">
          {t("criacao.comum.marca")}
        </span>
        <Select value={selecionada} onValueChange={setEscolha}>
          <SelectTrigger className="w-[260px]" aria-label={t("criacao.passoMarca.escolher")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {marcas.data?.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.nome}
              </SelectItem>
            ))}
            <SelectItem value={NOVA}>{t("criacao.marcas.nova")}</SelectItem>
          </SelectContent>
        </Select>
        {marcas.data && marcas.data.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {t("criacao.passoMarca.listaSalva")}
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
