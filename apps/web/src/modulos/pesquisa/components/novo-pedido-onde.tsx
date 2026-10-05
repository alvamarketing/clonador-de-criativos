import {
  AtSign,
  Globe,
  Megaphone,
  Search,
  Share2,
  Type,
  type LucideIcon,
} from "lucide-react"
import { Segmentado } from "@/components/segmentado"
import { t } from "@/lib/i18n"
import {
  alvosDaFonte,
  FONTES,
  type Alvo,
  type Fonte,
} from "@/modulos/pesquisa/lib/novo-pedido"

/** Os textos guardam a chave do dicionário: quem desenha traduz na hora. */
const FONTE: Record<Fonte, { texto: string; icone: LucideIcon }> = {
  anuncios: { texto: "pesquisa.novo.fonte.anuncios", icone: Megaphone },
  google: { texto: "pesquisa.novo.fonte.google", icone: Search },
  redes: { texto: "pesquisa.novo.fonte.redes", icone: Share2 },
}

const ALVO: Record<Alvo, { texto: string; icone: LucideIcon }> = {
  palavra: { texto: "pesquisa.novo.por.palavra", icone: Type },
  site: { texto: "pesquisa.novo.por.site", icone: Globe },
  perfil: { texto: "pesquisa.novo.por.perfil", icone: AtSign },
}

/** Uma frase que diz o que acontece em cada combinação que já existe. */
const EXPLICACAO: Record<Fonte, Partial<Record<Alvo, string>>> = {
  anuncios: {
    palavra: "pesquisa.novo.combo.anuncios.palavra",
    site: "pesquisa.novo.combo.anuncios.site",
  },
  google: { palavra: "pesquisa.novo.combo.google.palavra" },
  redes: { perfil: "pesquisa.novo.combo.redes.perfil" },
}

/**
 * "Onde buscar" e "Buscar por". As opções de "Buscar por" dependem da fonte: a combinação que ainda não existe aparece
 * desabilitada, com "em breve" escrito, e a que não faz sentido nem aparece.
 */
export function NovoPedidoOnde({
  fonte,
  por,
  aoTrocarFonte,
  aoTrocarAlvo,
}: {
  fonte: Fonte
  por: Alvo
  aoTrocarFonte: (f: Fonte) => void
  aoTrocarAlvo: (a: Alvo) => void
}) {
  const explicacao = EXPLICACAO[fonte][por]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <div className="space-y-2">
          <p className="eyebrow">{t("pesquisa.novo.onde")}</p>
          <Segmentado<Fonte>
            rotulo={t("pesquisa.novo.onde")}
            valor={fonte}
            aoMudar={aoTrocarFonte}
            opcoes={FONTES.map((f) => ({
              valor: f,
              texto: t(FONTE[f].texto),
              icone: FONTE[f].icone,
            }))}
          />
        </div>
        <div className="space-y-2">
          <p className="eyebrow">{t("pesquisa.novo.por")}</p>
          <Segmentado<Alvo>
            rotulo={t("pesquisa.novo.por")}
            valor={por}
            aoMudar={aoTrocarAlvo}
            opcoes={alvosDaFonte(fonte).map(({ alvo, disponivel }) => ({
              valor: alvo,
              texto: t(ALVO[alvo].texto),
              icone: ALVO[alvo].icone,
              desabilitada: !disponivel,
              dica: disponivel ? undefined : t("pesquisa.novo.embreve"),
            }))}
          />
        </div>
      </div>
      {explicacao && (
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t(explicacao)}
        </p>
      )}
    </div>
  )
}
