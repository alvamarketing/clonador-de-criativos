import { Segmentado } from "@/components/segmentado"
import { t } from "@/lib/i18n"
import { REDES, type Rede } from "@/modulos/pesquisa/lib/redes"

/** Escolha da rede social. Só mostra as redes dadas (para esconder as que o perfil já tem). */
export function SeletorDeRede({
  valor,
  aoMudar,
  redes = REDES.map((r) => r.id),
  desabilitado = false,
}: {
  valor: Rede
  aoMudar: (r: Rede) => void
  redes?: Rede[]
  desabilitado?: boolean
}) {
  return (
    <Segmentado<Rede>
      rotulo={t("pesquisa.novo.rede")}
      valor={valor}
      aoMudar={aoMudar}
      desabilitado={desabilitado}
      opcoes={REDES.filter((r) => redes.includes(r.id)).map((r) => ({ valor: r.id, texto: r.nome, icone: r.icone }))}
    />
  )
}
