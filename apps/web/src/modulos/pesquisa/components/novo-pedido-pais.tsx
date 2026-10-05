import { Campo } from "@/components/campo"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { localeAtual, t } from "@/lib/i18n"
import { nomeDoPais, PAISES_BUSCA } from "@/modulos/pesquisa/lib/google"

/** Escolha do país da busca. A mesma lista no Google e nos Anúncios, com os nomes no idioma da tela. */
export function CampoPais({
  id,
  valor,
  aoMudar,
  dica,
}: {
  id: string
  valor: string
  aoMudar: (codigo: string) => void
  dica: string
}) {
  return (
    <Campo id={id} rotulo={t("pesquisa.novo.pais.rotulo")} destaque dica={dica}>
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger
          id={id}
          className="w-full"
          aria-describedby={`${id}-dica`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAISES_BUSCA.map((codigo) => (
            <SelectItem key={codigo} value={codigo}>
              {nomeDoPais(codigo, localeAtual())}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  )
}
