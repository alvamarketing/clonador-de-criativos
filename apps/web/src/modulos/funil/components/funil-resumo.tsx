import type { ReactNode } from "react"
import { UserRound } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Bloco } from "@/modulos/pesquisa/components/google-sintese"
import { blocosDoResumo, leadTemConteudo } from "../lib/sintese"
import type { ResumoExecutivo } from "../lib/types"

function Resposta({
  rotulo,
  dica,
  valor,
}: {
  rotulo: string
  dica?: string
  valor: string
}) {
  if (typeof valor !== "string" || !valor.trim()) return null
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="eyebrow">{rotulo}</dt>
      {dica && (
        <dd className="text-[11px] leading-snug text-muted-foreground">
          {dica}
        </dd>
      )}
      <dd className="text-sm leading-relaxed [overflow-wrap:anywhere]">
        {valor}
      </dd>
    </div>
  )
}

/**
 * O resumo executivo do funil de uma pessoa: primeiro quem é o lead (quem, nível, consciência, dor e a confiança da leitura, com as ofertas
 * que a sustentam), depois os argumentos, as quebras de objeção, as estruturas de anúncio e de página e o caminho do funil. Cada achado
 * cita as ofertas que o sustentam, em chips que rolam até a coluna da oferta (o mesmo `citar` da comparação).
 */
export function ResumoExecutivoBloco({
  resumo,
  citar,
  paginas,
}: {
  resumo: ResumoExecutivo
  citar: (n: number) => ReactNode
  paginas: { indice: number; posicao: number }[]
}) {
  const lead = resumo.lead
  const ofertas = lead?.ofertas ?? []
  const blocos = blocosDoResumo(resumo)
  return (
    <div className="space-y-5">
      {leadTemConteudo(lead) && (
        <section
          aria-labelledby="funil-resumo-lead"
          className="surface space-y-3 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3
              id="funil-resumo-lead"
              className="flex min-w-0 items-center gap-2 text-base font-medium"
            >
              <UserRound
                className="size-4 shrink-0 text-brand-soft"
                aria-hidden
              />
              {t("funil.resumo.lead")}
            </h3>
            <Badge
              variant="outline"
              title={t("funil.resumo.confiancaDica")}
              className={cn(
                lead.confianca === "alta" ? "text-ok" : "text-muted-foreground"
              )}
            >
              {t(`pesquisa.google.confianca.${lead.confianca}`)}
            </Badge>
          </div>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Resposta rotulo={t("funil.resumo.leadQuem")} valor={lead.quem} />
            <Resposta rotulo={t("funil.resumo.leadNivel")} valor={lead.nivel} />
            <Resposta
              rotulo={t("funil.resumo.leadConsciencia")}
              dica={t("funil.resumo.leadConscienciaDica")}
              valor={lead.consciencia}
            />
            <Resposta rotulo={t("funil.resumo.leadDor")} valor={lead.dor} />
          </dl>
          {ofertas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {ofertas.map((n) => citar(n))}
            </div>
          )}
        </section>
      )}
      {blocos.map((b) => (
        <Bloco
          key={b.id}
          titulo={b.titulo}
          nota={b.nota}
          achados={b.achados}
          citar={citar}
          paginas={paginas}
        />
      ))}
    </div>
  )
}
