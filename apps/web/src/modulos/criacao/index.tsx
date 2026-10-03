import { Images, WandSparkles } from "lucide-react"
import { useLocation } from "react-router"
import type { ModuloWeb } from "@/registro-modulos"
import { BotaoClonar } from "./components/botao-clonar"
import { SeletorDeMarca } from "./components/seletor-de-marca"
import { ClonarPage } from "./pages/clonar"
import { CriativosPage } from "./pages/criativos"
import { MarcasPage } from "./pages/marcas"
import en from "./i18n/en"
import es from "./i18n/es"
import pt from "./i18n/pt"

/** Muda de clone pelo mesmo endereço (?clone=...): a chave recomeça a página. */
function ClonarComChave() {
  const { search } = useLocation()
  return <ClonarPage key={search} />
}

/** Módulo Criação: marcas, materiais e criativos clonados. Depende da Pesquisa, que traz as referências. */
export const modulo: ModuloWeb = {
  id: "criacao",
  nome: "Criação",
  ordem: 20,
  rotas: [
    { path: "/criativos", elemento: <CriativosPage /> },
    { path: "/marcas", elemento: <MarcasPage /> },
    { path: "/clonar/:perfilId/:publicacaoId", elemento: <ClonarComChave /> },
  ],
  menu: [
    {
      grupo: "criacao.menu.grupo",
      ordemGrupo: 20,
      para: "/criativos",
      texto: "criacao.menu.criativos",
      icone: WandSparkles,
      tambem: "/clonar",
    },
    {
      grupo: "criacao.menu.grupo",
      ordemGrupo: 20,
      para: "/marcas",
      texto: "criacao.menu.marcas",
      icone: Images,
    },
  ],
  encaixes: {
    "pesquisa:clonar": BotaoClonar,
    "pesquisa:novo-pedido-marca": SeletorDeMarca,
  },
  mensagens: { pt, en, es },
}
