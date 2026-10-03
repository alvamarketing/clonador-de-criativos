import { registrarMensagens } from "@/lib/i18n"
import en from "./en"
import es from "./es"
import pt from "./pt"

// Os textos do núcleo entram antes de qualquer tela. Os de cada módulo entram junto com o módulo (veja registro-modulos.tsx).
registrarMensagens({ pt, en, es })
