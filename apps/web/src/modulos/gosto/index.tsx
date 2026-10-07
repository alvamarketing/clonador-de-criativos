import { Heart } from "lucide-react"
import type { ModuloWeb } from "@/registro-modulos"
import en from "./i18n/en"
import es from "./i18n/es"
import pt from "./i18n/pt"
import { GostoPage } from "./pages/gosto"

/**
 * Módulo Meu gosto: o histórico do Instagram vira a lista de contas que a pessoa acompanha e o retrato do que ela consome.
 * Depende da Pesquisa (o grupo do menu, os rótulos das dimensões e o cifrão de custo). O núcleo descobre este arquivo sozinho.
 */
export const modulo: ModuloWeb = {
  id: "gosto",
  nome: "Meu gosto",
  // Menor primeiro. Pesquisa é 10, Criação é 20 e o Funil é 100.
  ordem: 110,
  rotas: [{ path: "/gosto", elemento: <GostoPage /> }],
  // No menu vão chaves de tradução, não os textos. O item entra no grupo da Pesquisa, o mesmo de Anúncios, Google, Redes sociais e Funil.
  menu: [
    {
      grupo: "pesquisa.menu.grupo",
      ordemGrupo: 10,
      para: "/gosto",
      texto: "gosto.menu.item",
      icone: Heart,
    },
  ],
  mensagens: { pt, en, es },
}
