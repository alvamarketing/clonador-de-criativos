import { useRef, useState, type FormEvent } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { LoaderCircle, Search, TriangleAlert } from "lucide-react"
import { useNavigate, useSearchParams } from "react-router"
import { Aviso } from "@/components/aviso"
import { Campo } from "@/components/campo"
import { CampoQuantidade } from "@/components/campo-quantidade"
import { ComoFunciona } from "@/components/como-funciona"
import {
  NovoPedidoCusto,
  situacaoDoCusto,
} from "@/components/novo-pedido-custo"
import {
  OpcoesDeBusca,
  SEM_MARCA,
  SeletorDeMarca,
} from "@/components/novo-pedido-opcoes"
import { NovoPedidoTipo } from "@/components/novo-pedido-tipo"
import {
  dominioDoSite,
  ehTipoNovo,
  FAIXA,
  MAX_PALAVRAS,
  palavrasDeBusca,
  quantidadeNaFaixa,
  usuarioDoInstagram,
  type TipoNovo,
} from "@/components/novo-pedido-validacao"
import { PageHeader } from "@/components/page-header"
import { PedidosRecentes } from "@/components/pedidos-recentes"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api, ServidorFora } from "@/lib/api"
import { useMarcas } from "@/lib/queries"
import type { EstimativaPedido, NovoPedido } from "@/lib/types"

/** O que vai ao servidor: um pedido de anúncios, ou a análise de um perfil. */
type Corpo = NovoPedido | { tipo: "perfil"; usuario: string; limite: number }

/** Mensagem curta para quando o campo principal não serve. */
function erroDoCampo(tipo: TipoNovo, texto: string): string {
  const vazio = texto.trim() === ""
  if (tipo === "palavra") return "Escreva ao menos uma palavra de busca."
  if (tipo === "site")
    return vazio
      ? "Escreva o endereço do site."
      : "Isso não parece um site. Use algo como loja.com.br."
  return vazio
    ? "Escreva o @ do perfil."
    : "Esse nome de perfil não parece válido. Use algo como @nomedoperfil."
}

export function NovoPedidoPage() {
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const [busca, setBusca] = useSearchParams()
  const param = busca.get("tipo")
  const tipo: TipoNovo = ehTipoNovo(param) ? param : "palavra"

  // Cada tipo guarda o que a pessoa digitou: trocar de aba e voltar não apaga nada.
  const [palavras, setPalavras] = useState("")
  const [site, setSite] = useState("")
  const [usuario, setUsuario] = useState("")
  const [quantidades, setQuantidades] = useState<Record<TipoNovo, string>>({
    palavra: String(FAIXA.palavra.padrao),
    site: String(FAIXA.site.padrao),
    perfil: String(FAIXA.perfil.padrao),
  })
  const [marcaEscolhida, setMarcaEscolhida] = useState(SEM_MARCA)
  const [incluirVideos, setIncluirVideos] = useState(true)
  const [apenasAtivos, setApenasAtivos] = useState(true)
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const quantidadeRef = useRef<HTMLInputElement>(null)

  const marcas = useMarcas()
  const marcaId = marcas.data?.some((m) => m.id === marcaEscolhida)
    ? marcaEscolhida
    : undefined

  const faixa = FAIXA[tipo]
  const quantidade = quantidadeNaFaixa(quantidades[tipo], faixa.min, faixa.max)
  const listaPalavras = palavrasDeBusca(palavras)
  const dominio = dominioDoSite(site)
  const perfil = usuarioDoInstagram(usuario)
  const textoDoCampo =
    tipo === "palavra" ? palavras : tipo === "site" ? site : usuario
  // O que de fato vai ao servidor: as 3 primeiras palavras, o domínio limpo ou o perfil limpo. Nulo quando não serve.
  const alvo =
    tipo === "palavra"
      ? listaPalavras.length > 0
        ? listaPalavras.slice(0, MAX_PALAVRAS).join(", ")
        : null
      : tipo === "site"
        ? dominio
        : perfil
  const erroCampo = alvo === null ? erroDoCampo(tipo, textoDoCampo) : null
  const erroQuantidade =
    quantidade === null
      ? `Use uma quantidade de ${faixa.min} a ${faixa.max}.`
      : null

  const estimativa = useQuery<EstimativaPedido>({
    queryKey: [
      "estimativa-novo",
      tipo,
      quantidade,
      tipo === "perfil" ? null : incluirVideos,
    ],
    queryFn: () =>
      tipo === "perfil"
        ? api.estimarAnalise(quantidade!)
        : api.estimarPedido(tipo, quantidade!, incluirVideos),
    enabled: quantidade !== null,
    // O gasto de hoje muda a cada pedido: nada de reaproveitar número velho.
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.error instanceof ServidorFora ? 5000 : false,
  })
  const pronta =
    quantidade !== null &&
    estimativa.data !== undefined &&
    !estimativa.isPlaceholderData
  const situacao = situacaoDoCusto(pronta ? estimativa.data : undefined)

  const pedir = useMutation({
    mutationFn: async (corpo: Corpo) => {
      if (corpo.tipo === "perfil") {
        const r = await api.iniciarAnalise(corpo.usuario, corpo.limite)
        return { destino: `/perfil/${r.perfilId}`, lista: "perfis" }
      }
      const r = await api.criarPedido(corpo)
      return {
        destino:
          corpo.tipo === "site" ? `/concorrentes/${r.id}` : `/anuncios/${r.id}`,
        lista: "pedidos",
      }
    },
    onSuccess: (r) => {
      void cliente.invalidateQueries({ queryKey: [r.lista] })
      navegar(r.destino)
    },
  })

  const trocarTipo = (novo: TipoNovo) => {
    setBusca(
      (antes) => {
        const depois = new URLSearchParams(antes)
        depois.set("tipo", novo)
        return depois
      },
      { replace: true }
    )
    setTentou(false)
    pedir.reset()
  }

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setTentou(true)
    if (pedir.isPending) return
    if (alvo === null) return campo.current?.focus()
    if (quantidade === null) return quantidadeRef.current?.focus()
    if (!pronta || situacao.bloqueado) return
    pedir.mutate(
      tipo === "perfil"
        ? { tipo, usuario: alvo, limite: quantidade }
        : {
            tipo,
            termo: alvo,
            limite: quantidade,
            incluirVideos,
            apenasAtivos,
            marcaId: marcaId,
          }
    )
  }

  const aoMudarQuantidade = (v: string) =>
    setQuantidades((q) => ({ ...q, [tipo]: v }))

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Novo pedido"
        titulo="O que você quer clonar hoje?"
        descricao="Escolha o tipo de pesquisa, veja o custo e peça. A análise roda sozinha ao clicar; só a geração de imagem pede confirmação depois."
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={enviar} noValidate className="surface p-5 sm:p-6">
          {/* Enquanto o pedido é enviado, tudo fica travado de uma vez. */}
          <fieldset disabled={pedir.isPending} className="min-w-0 space-y-6">
            <legend className="sr-only">Novo pedido de pesquisa</legend>

            <div className="space-y-2">
              <p className="eyebrow">Tipo de pesquisa</p>
              <NovoPedidoTipo tipo={tipo} aoTrocar={trocarTipo} />
            </div>

            {tipo === "palavra" && (
              <Campo
                id="pedido-palavras"
                rotulo="Palavras de busca"
                destaque
                dica={
                  listaPalavras.length === 0
                    ? "Até 3, separadas por vírgula."
                    : `Até 3, separadas por vírgula. Vou buscar: ${listaPalavras.slice(0, MAX_PALAVRAS).join(" · ")}.${listaPalavras.length > MAX_PALAVRAS ? " Só as 3 primeiras entram na busca." : ""}`
                }
                erro={tentou ? erroCampo : null}
              >
                <Input
                  ref={campo}
                  id="pedido-palavras"
                  value={palavras}
                  onChange={(e) => setPalavras(e.target.value)}
                  placeholder="botox, lipo de papada, massa artesanal"
                  maxLength={200}
                  autoComplete="off"
                  aria-invalid={tentou && erroCampo !== null}
                  aria-describedby={
                    tentou && erroCampo
                      ? "pedido-palavras-erro"
                      : "pedido-palavras-dica"
                  }
                />
              </Campo>
            )}
            {tipo === "site" && (
              <Campo
                id="pedido-site"
                rotulo="Site do concorrente"
                destaque
                dica={
                  dominio
                    ? `Vou buscar anúncios que levam a ${dominio}.`
                    : "Ex.: pagina.com.br. Pode colar o endereço completo, com https://."
                }
                erro={tentou ? erroCampo : null}
              >
                <Input
                  ref={campo}
                  id="pedido-site"
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  placeholder="pagina.com.br"
                  inputMode="url"
                  maxLength={200}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={tentou && erroCampo !== null}
                  aria-describedby={
                    tentou && erroCampo
                      ? "pedido-site-erro"
                      : "pedido-site-dica"
                  }
                />
              </Campo>
            )}
            {tipo === "perfil" && (
              <Campo
                id="pedido-perfil"
                rotulo="Perfil do Instagram"
                destaque
                dica="Só perfis públicos. Pode escrever @usuario ou colar o endereço do perfil."
                erro={tentou ? erroCampo : null}
              >
                <Input
                  ref={campo}
                  id="pedido-perfil"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  placeholder="@usuario"
                  maxLength={200}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={tentou && erroCampo !== null}
                  aria-describedby={
                    tentou && erroCampo
                      ? "pedido-perfil-erro"
                      : "pedido-perfil-dica"
                  }
                />
              </Campo>
            )}

            {tipo !== "perfil" && (
              <SeletorDeMarca
                marcas={marcas.data}
                valor={marcaId ?? SEM_MARCA}
                aoMudar={setMarcaEscolhida}
              />
            )}

            <CampoQuantidade
              ref={quantidadeRef}
              id="pedido-quantidade"
              rotulo={
                tipo === "perfil" ? "Quantas publicações" : "Quantos anúncios"
              }
              valor={quantidades[tipo]}
              aoMudar={aoMudarQuantidade}
              min={faixa.min}
              max={faixa.max}
              atalhos={faixa.atalhos}
              erro={
                tentou || quantidades[tipo].trim() !== ""
                  ? erroQuantidade
                  : null
              }
              dica={
                tipo === "site"
                  ? `De ${faixa.min} a ${faixa.max}. O app busca o dobro do que você pede na Ad Library (a biblioteca de anúncios da Meta), porque nem todo anúncio encontrado leva ao site. Você pode receber menos anúncios do que pediu.`
                  : tipo === "perfil"
                    ? `De ${faixa.min} a ${faixa.max}. O app pega as publicações mais recentes.`
                    : `De ${faixa.min} a ${faixa.max}.`
              }
            />

            {tipo !== "perfil" && (
              <OpcoesDeBusca
                incluirVideos={incluirVideos}
                apenasAtivos={apenasAtivos}
                aoMudarVideos={setIncluirVideos}
                aoMudarAtivos={setApenasAtivos}
              />
            )}

            <NovoPedidoCusto
              consulta={estimativa}
              quantidadeOk={quantidade !== null}
              tipo={tipo}
              incluirVideos={incluirVideos}
            />

            {pedir.isError && (
              <div role="alert">
                <Aviso
                  tom="perigo"
                  icone={<TriangleAlert className="size-4" />}
                >
                  {pedir.error.message}
                </Aviso>
              </div>
            )}

            <div className="space-y-2">
              <Button
                type="submit"
                size="lg"
                disabled={pedir.isPending || !pronta || situacao.bloqueado}
                className="h-11 w-full gap-2 text-base sm:w-auto sm:px-6"
              >
                {pedir.isPending ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Search className="size-4" />
                )}
                {pedir.isPending
                  ? "Enviando o pedido"
                  : "Pedir busca e análise"}
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Ao clicar, a coleta começa e você autoriza o valor estimado
                acima.
              </p>
            </div>
          </fieldset>
        </form>

        <div className="lg:sticky lg:top-24">
          <ComoFunciona />
        </div>
      </div>

      <PedidosRecentes />
    </div>
  )
}
