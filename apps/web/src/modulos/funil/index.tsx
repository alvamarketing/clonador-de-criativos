import { Funnel } from "lucide-react"
import type { ModuloWeb } from "@/registro-modulos"
import en from "./i18n/en"
import es from "./i18n/es"
import pt from "./i18n/pt"
import { FunilPage } from "./pages/funil"
import { FunisPage } from "./pages/funis"
import { NovoFunilPage } from "./pages/novo"

/**
 * Módulo Funil: o mapa do funil de uma pessoa ou empresa (a página dela na Biblioteca de Anúncios, o padrão), de uma palavra ou do Google,
 * do anúncio à página, da página à chamada e às redes. Depende da Pesquisa, que faz a busca, a leitura das páginas e a coleta dos
 * anúncios. O núcleo descobre este arquivo sozinho.
 */
export const modulo: ModuloWeb = {
  id: "funil",
  nome: "Funil",
  // Menor primeiro. Pesquisa é 10 e Criação é 20.
  ordem: 100,
  rotas: [
    { path: "/funil", elemento: <FunisPage /> },
    { path: "/funil/novo", elemento: <NovoFunilPage /> },
    { path: "/funil/:id", elemento: <FunilPage /> },
  ],
  // No menu vão chaves de tradução, não os textos. O item entra no grupo da Pesquisa, o mesmo de Anúncios, Google e Redes sociais.
  menu: [
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/funil",
      texto: "funil.menu.item",
      icone: Funnel,
    },
  ],
  mensagens: { pt, en, es },
}
