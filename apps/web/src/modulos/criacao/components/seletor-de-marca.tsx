import { useEffect } from "react"
import { Link } from "react-router"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Trans } from "@/components/trans"
import { t } from "@/lib/i18n"
import { useMarcas } from "@/modulos/criacao/lib/queries"
import type { Encaixes } from "@/registro-modulos"

/** Valor do seletor para "nenhuma marca" (o seletor não aceita valor vazio). */
const SEM_MARCA = "sem-marca"

/** Marca opcional do pedido. Ela já vem escolhida na hora de clonar um anúncio que veio dele. */
export function SeletorDeMarca({ valor, aoMudar }: Encaixes["pesquisa:novo-pedido-marca"]) {
  const marcas = useMarcas()
  const lista = marcas.data

  // Se a marca escolhida deixou de existir (foi apagada), o pedido segue sem marca.
  useEffect(() => {
    if (valor && lista && !lista.some((m) => m.id === valor)) aoMudar(undefined)
  }, [valor, lista, aoMudar])

  return (
    <div className="space-y-1.5">
      <label htmlFor="pedido-marca" className="eyebrow">
        {t("criacao.seletorMarca.rotulo")}
      </label>
      <Select
        value={valor && lista?.some((m) => m.id === valor) ? valor : SEM_MARCA}
        onValueChange={(v) => aoMudar(v === SEM_MARCA ? undefined : v)}
      >
        <SelectTrigger
          id="pedido-marca"
          className="w-full"
          aria-describedby="pedido-marca-dica"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_MARCA}>{t("criacao.seletorMarca.semMarca")}</SelectItem>
          {lista?.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p
        id="pedido-marca-dica"
        className="text-xs leading-relaxed text-muted-foreground"
      >
        {t("criacao.seletorMarca.dica")}
        {lista?.length === 0 && (
          <>
            {" "}
            <Trans
              chave="criacao.seletorMarca.semMarcas"
              componentes={{
                link: (
                  <Link
                    to="/marcas"
                    className="text-foreground underline underline-offset-4"
                  />
                ),
              }}
            />
          </>
        )}
      </p>
    </div>
  )
}
