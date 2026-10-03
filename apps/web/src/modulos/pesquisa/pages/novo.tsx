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
import { CampoQuantidade } from "@/modulos/pesquisa/components/campo-quantidade"
import { ComoFunciona } from "@/modulos/pesquisa/components/como-funciona"
import {
  NovoPedidoCusto,
  situacaoDoCusto,
} from "@/modulos/pesquisa/components/novo-pedido-custo"
import { OpcoesDeBusca } from "@/modulos/pesquisa/components/novo-pedido-opcoes"
import { NovoPedidoTipo } from "@/modulos/pesquisa/components/novo-pedido-tipo"
import {
  dominioDoSite,
  ehTipoNovo,
  FAIXA,
  MAX_PALAVRAS,
  palavrasDeBusca,
  quantidadeNaFaixa,
  type TipoNovo,
} from "@/modulos/pesquisa/components/novo-pedido-validacao"
import { PageHeader } from "@/components/page-header"
import { PedidosRecentes } from "@/modulos/pesquisa/components/pedidos-recentes"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { SeletorDeRede } from "@/modulos/pesquisa/components/seletor-de-rede"
import { redeDe, type Rede } from "@/modulos/pesquisa/lib/redes"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { Encaixe } from "@/registro-modulos"
import type { EstimativaPedido, NovoPedido } from "@/modulos/pesquisa/lib/types"

/** O que vai ao servidor: um pedido de anúncios, ou a análise de um perfil. */
type Corpo = NovoPedido | { tipo: "perfil"; usuario: string; limite: number; plataforma: Rede }

/** Mensagem curta para quando o campo principal não serve. */
function erroDoCampo(tipo: TipoNovo, texto: string): string {
  const vazio = texto.trim() === ""
  if (tipo === "palavra") return t("pesquisa.novo.erro.palavra")
  if (tipo === "site")
    return vazio
      ? t("pesquisa.novo.erro.siteVazio")
      : t("pesquisa.novo.erro.siteInvalido")
  return vazio
    ? t("pesquisa.novo.erro.perfilVazio")
    : t("pesquisa.novo.erro.perfilInvalido")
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
  const [plataforma, setPlataforma] = useState<Rede>("instagram")
  const [quantidades, setQuantidades] = useState<Record<TipoNovo, string>>({
    palavra: String(FAIXA.palavra.padrao),
    site: String(FAIXA.site.padrao),
    perfil: String(FAIXA.perfil.padrao),
  })
  const [marcaId, setMarcaId] = useState<string | undefined>(undefined)
  const [incluirVideos, setIncluirVideos] = useState(true)
  const [apenasAtivos, setApenasAtivos] = useState(true)
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const quantidadeRef = useRef<HTMLInputElement>(null)

  const faixa = FAIXA[tipo]
  const quantidade = quantidadeNaFaixa(quantidades[tipo], faixa.min, faixa.max)
  const listaPalavras = palavrasDeBusca(palavras)
  const dominio = dominioDoSite(site)
  const perfil = redeDe(plataforma).limpar(usuario)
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
      ? t("pesquisa.novo.quantidade.erro", { min: faixa.min, max: faixa.max })
      : null

  const estimativa = useQuery<EstimativaPedido>({
    queryKey: [
      "estimativa-novo",
      tipo,
      quantidade,
      tipo === "perfil" ? plataforma : incluirVideos,
    ],
    queryFn: () =>
      tipo === "perfil"
        ? apiPesquisa.estimarAnalise(quantidade!, plataforma)
        : apiPesquisa.estimarPedido(tipo, quantidade!, incluirVideos),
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
        const r = await apiPesquisa.iniciarAnalise(
          corpo.usuario,
          corpo.limite,
          corpo.plataforma
        )
        return {
          destino: r.acompanhadoId
            ? `/organico/${r.acompanhadoId}`
            : `/perfil/${r.perfilId}`,
          lista: "perfis",
        }
      }
      const r = await apiPesquisa.criarPedido(corpo)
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
        ? { tipo, usuario: alvo, limite: quantidade, plataforma }
        : {
            tipo,
            termo: alvo,
            limite: quantidade,
            incluirVideos,
            apenasAtivos,
            marcaId,
          }
    )
  }

  const aoMudarQuantidade = (v: string) =>
    setQuantidades((q) => ({ ...q, [tipo]: v }))

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.novoPedido")}
        titulo={t("pesquisa.novo.titulo")}
        descricao={t("pesquisa.novo.descricao")}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <form onSubmit={enviar} noValidate className="surface p-5 sm:p-6">
          {/* Enquanto o pedido é enviado, tudo fica travado de uma vez. */}
          <fieldset disabled={pedir.isPending} className="min-w-0 space-y-6">
            <legend className="sr-only">{t("pesquisa.novo.legenda")}</legend>

            <div className="space-y-2">
              <p className="eyebrow">{t("pesquisa.novo.tipoDePesquisa")}</p>
              <NovoPedidoTipo tipo={tipo} aoTrocar={trocarTipo} />
            </div>

            {tipo === "palavra" && (
              <Campo
                id="pedido-palavras"
                rotulo={t("pesquisa.novo.palavras.rotulo")}
                destaque
                dica={
                  listaPalavras.length === 0
                    ? t("pesquisa.novo.palavras.dica")
                    : t(
                        listaPalavras.length > MAX_PALAVRAS
                          ? "pesquisa.novo.palavras.dicaExcesso"
                          : "pesquisa.novo.palavras.dicaBusca",
                        {
                          palavras: listaPalavras
                            .slice(0, MAX_PALAVRAS)
                            .join(" · "),
                        }
                      )
                }
                erro={tentou ? erroCampo : null}
              >
                <Input
                  ref={campo}
                  id="pedido-palavras"
                  value={palavras}
                  onChange={(e) => setPalavras(e.target.value)}
                  placeholder={t("pesquisa.novo.palavras.exemplo")}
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
                rotulo={t("pesquisa.comum.siteDoConcorrente")}
                destaque
                dica={
                  dominio
                    ? t("pesquisa.novo.site.dica", { dominio })
                    : t("pesquisa.novo.site.dicaVazia")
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
              <div className="space-y-2">
                <p className="eyebrow">{t("pesquisa.novo.rede")}</p>
                <SeletorDeRede valor={plataforma} aoMudar={setPlataforma} />
              </div>
            )}
            {tipo === "perfil" && (
              <Campo
                id="pedido-perfil"
                rotulo={t("pesquisa.novo.perfil.rotulo", { rede: redeDe(plataforma).nome })}
                destaque
                dica={
                  redeDe(plataforma).lePublicacoes
                    ? t("pesquisa.novo.perfil.dica")
                    : t("pesquisa.novo.perfil.dicaSemLeitura", { rede: redeDe(plataforma).nome })
                }
                erro={tentou ? erroCampo : null}
              >
                <Input
                  ref={campo}
                  id="pedido-perfil"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  placeholder={redeDe(plataforma).exemplo}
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
              <Encaixe
                nome="pesquisa:novo-pedido-marca"
                props={{ valor: marcaId, aoMudar: setMarcaId }}
              />
            )}

            <CampoQuantidade
              ref={quantidadeRef}
              id="pedido-quantidade"
              rotulo={
                tipo === "perfil"
                  ? t("pesquisa.novo.quantidade.rotuloPublicacoes")
                  : t("pesquisa.novo.quantidade.rotuloAnuncios")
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
              dica={t(
                tipo === "site"
                  ? "pesquisa.novo.quantidade.dicaSite"
                  : tipo === "perfil"
                    ? "pesquisa.novo.quantidade.dicaPerfil"
                    : "pesquisa.novo.quantidade.dica",
                { min: faixa.min, max: faixa.max }
              )}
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
                  ? t("pesquisa.novo.enviando")
                  : t("pesquisa.novo.pedir")}
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t("pesquisa.novo.autorizacao")}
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
