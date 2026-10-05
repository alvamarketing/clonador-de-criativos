import { CirclePlus, Megaphone, Search, Share2, UsersRound } from "lucide-react"
import type { ModuloWeb } from "@/registro-modulos"
import {
  AvisoDemonstracao,
  SeloDemonstracao,
} from "./components/aviso-demonstracao"
import { RedirecionarLista } from "./components/redirecionar-lista"
import { AcompanhadoPage } from "./pages/acompanhado"
import { AnunciosPage } from "./pages/anuncios"
import { PedidoPage } from "./pages/anuncios/pedido"
import { ConcorrentePage } from "./pages/concorrentes/concorrente"
import { BuscaGooglePage } from "./pages/concorrentes/google-busca"
import { EtiquetaPage } from "./pages/etiquetas/etiqueta"
import { EtiquetasPage } from "./pages/etiquetas"
import { GooglePage } from "./pages/google"
import { NovoPedidoPage } from "./pages/novo"
import { PerfilPage } from "./pages/perfil"
import { RedesPage } from "./pages/redes"
import en from "./i18n/en"
import es from "./i18n/es"
import pt from "./i18n/pt"

/**
 * Módulo Pesquisa: o pedido único (Novo pedido) e o histórico de cada fonte (Anúncios, Google e Redes sociais), mais as etiquetas
 * (pessoas e negócios) que reúnem tudo. É a base do produto.
 */
export const modulo: ModuloWeb = {
  id: "pesquisa",
  nome: "Pesquisa",
  ordem: 10,
  rotas: [
    { path: "/", elemento: <NovoPedidoPage /> },
    { path: "/anuncios", elemento: <AnunciosPage /> },
    { path: "/anuncios/:id", elemento: <PedidoPage /> },
    { path: "/google", elemento: <GooglePage /> },
    { path: "/redes", elemento: <RedesPage /> },
    // Os endereços antigos das listas levam às novas (e guardam a etiqueta escolhida).
    { path: "/concorrentes", elemento: <RedirecionarLista para="/anuncios" /> },
    { path: "/concorrentes/google", elemento: <RedirecionarLista para="/google" /> },
    { path: "/organico", elemento: <RedirecionarLista para="/redes" /> },
    // Os endereços de cada item não mudam: quem guardou o link continua achando a página.
    { path: "/concorrentes/google/:id", elemento: <BuscaGooglePage /> },
    { path: "/concorrentes/:id", elemento: <ConcorrentePage /> },
    { path: "/organico/:id", elemento: <AcompanhadoPage /> },
    { path: "/perfil/:id", elemento: <PerfilPage /> },
    { path: "/etiquetas", elemento: <EtiquetasPage /> },
    { path: "/etiquetas/:id", elemento: <EtiquetaPage /> },
  ],
  menu: [
    { para: "/", texto: "pesquisa.menu.novoPedido", icone: CirclePlus, destaque: true },
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/anuncios",
      texto: "pesquisa.menu.anuncios",
      icone: Megaphone,
      // O pedido por site abre em /concorrentes/:id.
      tambem: "/concorrentes/",
    },
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/google",
      texto: "pesquisa.menu.google",
      icone: Search,
      tambem: "/concorrentes/google",
    },
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/redes",
      texto: "pesquisa.menu.redes",
      icone: Share2,
      // Os perfis acompanhados abrem em /organico/:id, e as contas soltas em /perfil/:id.
      tambem: ["/organico", "/perfil"],
    },
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/etiquetas",
      texto: "pesquisa.menu.etiquetas",
      icone: UsersRound,
    },
  ],
  encaixes: {
    cabecalho: SeloDemonstracao,
    "menu-rodape": AvisoDemonstracao,
  },
  mensagens: { pt, en, es },
}
