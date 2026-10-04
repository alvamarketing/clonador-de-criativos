import { Globe, Search } from "lucide-react"
import { useLocation, useNavigate } from "react-router"
import { Segmentado } from "@/components/segmentado"
import { t } from "@/lib/i18n"

/** Duas formas de achar concorrentes: pelo site (anúncios da Meta) ou pela palavra que a pessoa digita no Google. */
export function AbasConcorrentes() {
  const { pathname } = useLocation()
  const navegar = useNavigate()
  const valor = pathname.startsWith("/concorrentes/google") ? "palavra" : "site"
  return (
    <Segmentado
      rotulo={t("pesquisa.google.abas.rotulo")}
      valor={valor}
      opcoes={[
        { valor: "site", texto: t("pesquisa.google.abas.site"), icone: Globe },
        { valor: "palavra", texto: t("pesquisa.google.abas.palavra"), icone: Search },
      ]}
      aoMudar={(v) => navegar(v === "site" ? "/concorrentes" : "/concorrentes/google")}
    />
  )
}
