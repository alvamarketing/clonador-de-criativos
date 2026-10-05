import { CirclePlus, Megaphone, Radar, Sprout, UsersRound } from "lucide-react"
import type { ModuloWeb } from "@/registro-modulos"
import {
  AvisoDemonstracao,
  SeloDemonstracao,
} from "./components/aviso-demonstracao"
import { AcompanhadoPage } from "./pages/acompanhado"
import { AnunciosPage } from "./pages/anuncios"
import { PedidoPage } from "./pages/anuncios/pedido"
import { ConcorrentesPage } from "./pages/concorrentes"
import { ConcorrentePage } from "./pages/concorrentes/concorrente"
import { BuscaGooglePage } from "./pages/concorrentes/google-busca"
import { ConcorrentesGooglePage } from "./pages/concorrentes/google"
import { EtiquetaPage } from "./pages/etiquetas/etiqueta"
import { EtiquetasPage } from "./pages/etiquetas"
import { NovoPedidoPage } from "./pages/novo"
import { Organico } from "./pages/organico"
import { PerfilPage } from "./pages/perfil"
import en from "./i18n/en"
import es from "./i18n/es"
import pt from "./i18n/pt"

/** Módulo Pesquisa: pedidos de anúncios, concorrentes, perfis orgânicos e as etiquetas (pessoas e negócios) que reúnem tudo. É a base do produto. */
export const modulo: ModuloWeb = {
  id: "pesquisa",
  nome: "Pesquisa",
  ordem: 10,
  rotas: [
    { path: "/", elemento: <NovoPedidoPage /> },
    { path: "/anuncios", elemento: <AnunciosPage /> },
    { path: "/anuncios/:id", elemento: <PedidoPage /> },
    { path: "/concorrentes", elemento: <ConcorrentesPage /> },
    { path: "/concorrentes/google", elemento: <ConcorrentesGooglePage /> },
    { path: "/concorrentes/google/:id", elemento: <BuscaGooglePage /> },
    { path: "/concorrentes/:id", elemento: <ConcorrentePage /> },
    { path: "/organico", elemento: <Organico /> },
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
    },
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/concorrentes",
      texto: "pesquisa.menu.concorrentes",
      icone: Radar,
    },
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/organico",
      texto: "pesquisa.menu.organico",
      icone: Sprout,
      tambem: "/perfil",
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
