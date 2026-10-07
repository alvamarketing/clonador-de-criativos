# Instalar el módulo Pesquisa (versión 1.16.0)

> Esta guía también existe en otros idiomas: [Português](INSTALAR.md) y [English](INSTALL.md).

Espía a competidores y perfiles en un solo pedido: anuncios de la Meta Ad Library por palabra, por sitio web o por página, búsquedas por palabra en Google (con las páginas leídas y un resumen de lo que tienen en común) y perfiles de redes sociales (Instagram, TikTok, Facebook y YouTube), leídos por IA, con actualización automática y los patrones que funcionan.

## Antes de empezar

- El Clonador base ya está instalado y se abre en el navegador en http://localhost:5310.
- Este módulo necesita el núcleo **1.9.0** o más nuevo (la versión que está en `package.json`).
- Claves que usa: OpenRouter, Apify, Jev (opcional). Pegas cada una en Configuración, dentro de la app.
- El archivo que recibiste se llama `clonador-modulo-pesquisa-1.16.0.zip`. Guárdalo fuera de la carpeta del proyecto.
- El comando `pnpm modulo` habla el idioma de tu terminal (portugués, inglés o español). Para cambiarlo, usa `--idioma pt`, `--idioma en` o `--idioma es` (por ejemplo, `pnpm modulo listar --idioma en`), o define la variable `CLONADOR_IDIOMA`.

## Instalar, opción automática (recomendada)

1. Abre la terminal en la carpeta del proyecto (la carpeta que tiene el `package.json`).
2. Ejecuta esto (cambia la ruta por el lugar donde guardaste el zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-pesquisa-1.16.0.zip
```

3. El comando revisa el zip, copia los archivos a los lugares correctos y termina con la lista de verificación. Todas las líneas deben empezar con ✓. Cuando todo sale bien, la última línea es: "Siguiente paso: reinicia el servidor (Ctrl+C y pnpm dev:all). Las tablas nuevas se crean solas."
4. Reinicia el servidor: en la terminal donde se ejecuta la app, presiona `Ctrl+C` y ejecuta `pnpm dev:all` de nuevo. Las tablas nuevas de la base de datos se crean solas en ese arranque.

## Instalar, opción manual (sin el comando)

El zip tiene la misma estructura de carpetas que el proyecto: cada archivo ya está en su ruta final. Basta con descomprimirlo encima de la carpeta del proyecto, combinando las carpetas.

1. Mac o Linux, en la carpeta del proyecto:

```bash
unzip -o ~/Downloads/clonador-modulo-pesquisa-1.16.0.zip -d .
```

   Windows (PowerShell), en la carpeta del proyecto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-pesquisa-1.16.0.zip .
```

2. Reinicia el servidor (`Ctrl+C` y `pnpm dev:all`).
3. Ejecuta la verificación:

```bash
pnpm modulo verificar pesquisa
```

No se edita ningún archivo del núcleo de Clonador. El módulo solo agrega archivos nuevos y se integra solo: el servidor descubre la carpeta del módulo al arrancar, y la pantalla descubre su `index.tsx` al cargar.

## Cómo confirmar que funcionó

- En la terminal, `pnpm modulo verificar pesquisa` termina con "Todo en orden.".
- Con el servidor encendido, `pnpm modulo verificar pesquisa --servidor http://127.0.0.1:3310` confirma que el servidor ya cargó el módulo.
- En el navegador, el menú lateral pasa a mostrar: **Nuevo pedido**, **Anuncios**, **Google**, **Redes sociales**, **Personas y negocios**.
- Llena estos espacios de la pantalla: `cabecalho`, `menu-rodape`. Donde antes había un aviso de "módulo no instalado", ahora aparece la función.

## Qué cambia en la base de datos

El servidor aplica por su cuenta, en orden, estas migraciones (cada una solo una vez): `0001_pesquisa.sql`, `0002_sem_chave_cruzada.sql`, `0003_redes_e_agenda.sql`, `0004_buscas_google.sql`, `0005_etiquetas.sql`, `0006_varredura.sql`, `0007_pais_do_pedido.sql`, `0008_favoritas.sql`, `0009_modelo_de_pagina.sql`, `0010_captura_da_pagina.sql`, `0011_pedidos_sem_leitura.sql`. Solo crean tablas nuevas del módulo. Los datos que ya tienes no se borran.

## Dónde va cada archivo

Cada archivo viene en su ruta de destino: el zip y la carpeta del proyecto tienen la misma estructura. A continuación, para qué sirve cada carpeta.

**`apps/server/src/modulos/pesquisa/`**: Servidor: el punto de entrada del módulo y lo que hace sin pantalla.

- `apps/server/src/modulos/pesquisa/acoes-anuncios.ts`
- `apps/server/src/modulos/pesquisa/acoes-comum.ts`
- `apps/server/src/modulos/pesquisa/acoes-google.ts`
- `apps/server/src/modulos/pesquisa/acoes-pedidos.ts`
- `apps/server/src/modulos/pesquisa/acoes.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/acompanhados.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/agenda.ts`
- `apps/server/src/modulos/pesquisa/anuncios-analise.ts`
- `apps/server/src/modulos/pesquisa/anuncios.test.ts`
- `apps/server/src/modulos/pesquisa/anuncios.ts`
- `apps/server/src/modulos/pesquisa/atualizacao.ts`
- `apps/server/src/modulos/pesquisa/captura-da-pagina.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/captura-da-pagina.ts`
- `apps/server/src/modulos/pesquisa/coleta.test.ts`
- `apps/server/src/modulos/pesquisa/coleta.ts`
- `apps/server/src/modulos/pesquisa/engajamento.test.ts`
- `apps/server/src/modulos/pesquisa/engajamento.ts`
- `apps/server/src/modulos/pesquisa/estado-jev.test.ts`
- `apps/server/src/modulos/pesquisa/estado-jev.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-chaves.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-chaves.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-conteudo.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-favoritas.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-favoritas.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-tipo.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-tipo.ts`
- `apps/server/src/modulos/pesquisa/etiquetas.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas.ts`
- `apps/server/src/modulos/pesquisa/favoritas.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/google-tipos.ts`
- `apps/server/src/modulos/pesquisa/google.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/google.test.ts`
- `apps/server/src/modulos/pesquisa/google.ts`
- `apps/server/src/modulos/pesquisa/index.ts`
- `apps/server/src/modulos/pesquisa/instrucao-de-escrita.ts`
- `apps/server/src/modulos/pesquisa/integracao.test.ts`
- `apps/server/src/modulos/pesquisa/jobs-por-projeto.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/json-da-resposta.ts`
- `apps/server/src/modulos/pesquisa/leitura-funda.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/modelo-pagina.test.ts`
- `apps/server/src/modulos/pesquisa/modelo-pagina.ts`
- `apps/server/src/modulos/pesquisa/nota.ts`
- `apps/server/src/modulos/pesquisa/pagina-leitura.test.ts`
- `apps/server/src/modulos/pesquisa/pagina-leitura.ts`
- `apps/server/src/modulos/pesquisa/perguntas-pagina.ts`
- `apps/server/src/modulos/pesquisa/precos-retroativos.ts`
- `apps/server/src/modulos/pesquisa/roteiro.test.ts`
- `apps/server/src/modulos/pesquisa/roteiro.ts`
- `apps/server/src/modulos/pesquisa/schema.ts`
- `apps/server/src/modulos/pesquisa/sintese.ts`

**`apps/server/src/modulos/pesquisa/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/server/src/modulos/pesquisa/i18n/en.ts`
- `apps/server/src/modulos/pesquisa/i18n/es.ts`
- `apps/server/src/modulos/pesquisa/i18n/index.ts`
- `apps/server/src/modulos/pesquisa/i18n/pt.ts`

**`apps/server/src/modulos/pesquisa/jobs/`**: Servidor: tareas que se ejecutan en segundo plano, en la cola.

- `apps/server/src/modulos/pesquisa/jobs/baixar-midia.ts`
- `apps/server/src/modulos/pesquisa/jobs/buscar-google.ts`
- `apps/server/src/modulos/pesquisa/jobs/classificar-etiquetas.ts`
- `apps/server/src/modulos/pesquisa/jobs/classificar-publicacao.ts`
- `apps/server/src/modulos/pesquisa/jobs/coletar-anuncios.ts`
- `apps/server/src/modulos/pesquisa/jobs/coletar-perfil.ts`
- `apps/server/src/modulos/pesquisa/jobs/custos-coleta.ts`
- `apps/server/src/modulos/pesquisa/jobs/gerar-modelo.ts`
- `apps/server/src/modulos/pesquisa/jobs/google-comum.ts`
- `apps/server/src/modulos/pesquisa/jobs/ler-publicacao.ts`
- `apps/server/src/modulos/pesquisa/jobs/notas.ts`
- `apps/server/src/modulos/pesquisa/jobs/paginas-google.ts`
- `apps/server/src/modulos/pesquisa/jobs/sintetizar-google.ts`

**`apps/server/src/modulos/pesquisa/migracoes/`**: Base de datos: crea las tablas del módulo. Se ejecuta automáticamente cuando el servidor arranca.

- `apps/server/src/modulos/pesquisa/migracoes/0001_pesquisa.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0002_sem_chave_cruzada.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0003_redes_e_agenda.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0004_buscas_google.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0005_etiquetas.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0006_varredura.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0007_pais_do_pedido.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0008_favoritas.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0009_modelo_de_pagina.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0010_captura_da_pagina.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0011_pedidos_sem_leitura.sql`

**`apps/server/src/modulos/pesquisa/providers/`**: Servidor: habla con servicios externos (OpenRouter, Apify y similares).

- `apps/server/src/modulos/pesquisa/providers/apify-anuncios.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-google.test.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-google.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-instagram.ts`
- `apps/server/src/modulos/pesquisa/providers/leitor.test.ts`
- `apps/server/src/modulos/pesquisa/providers/leitor.ts`
- `apps/server/src/modulos/pesquisa/providers/leitura.test.ts`
- `apps/server/src/modulos/pesquisa/providers/leitura.ts`

**`apps/server/src/modulos/pesquisa/redes/`**: Servidor: apoyo interno del módulo.

- `apps/server/src/modulos/pesquisa/redes/facebook.ts`
- `apps/server/src/modulos/pesquisa/redes/index.ts`
- `apps/server/src/modulos/pesquisa/redes/instagram.ts`
- `apps/server/src/modulos/pesquisa/redes/redes.test.ts`
- `apps/server/src/modulos/pesquisa/redes/tiktok.ts`
- `apps/server/src/modulos/pesquisa/redes/tipos.ts`
- `apps/server/src/modulos/pesquisa/redes/util.ts`
- `apps/server/src/modulos/pesquisa/redes/youtube.ts`

**`apps/server/src/modulos/pesquisa/routes/`**: Servidor: las direcciones de la API, es decir, lo que la pantalla le pide al servidor.

- `apps/server/src/modulos/pesquisa/routes/acompanhados.ts`
- `apps/server/src/modulos/pesquisa/routes/analises.ts`
- `apps/server/src/modulos/pesquisa/routes/etiquetas-conteudo.ts`
- `apps/server/src/modulos/pesquisa/routes/etiquetas.ts`
- `apps/server/src/modulos/pesquisa/routes/google.ts`
- `apps/server/src/modulos/pesquisa/routes/pedidos.ts`
- `apps/server/src/modulos/pesquisa/routes/perfis.ts`

**`apps/server/src/modulos/pesquisa/scripts/`**: Servidor: comandos de apoyo (importación, mantenimiento).

- `apps/server/src/modulos/pesquisa/scripts/importar-local.ts`

**`apps/web/src/modulos/pesquisa/`**: Pantalla: el punto de entrada del módulo (rutas, menú y espacios).

- `apps/web/src/modulos/pesquisa/index.tsx`

**`apps/web/src/modulos/pesquisa/components/`**: Pantalla: piezas de página usadas por las pantallas del módulo.

- `apps/web/src/modulos/pesquisa/components/acompanhado-card.tsx`
- `apps/web/src/modulos/pesquisa/components/adicionar-rede-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/agenda-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncio-card.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncio-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-blocos.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-grade.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-padroes.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-util.ts`
- `apps/web/src/modulos/pesquisa/components/atualizar-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/aviso-demonstracao.tsx`
- `apps/web/src/modulos/pesquisa/components/campo-quantidade.tsx`
- `apps/web/src/modulos/pesquisa/components/canal-card.tsx`
- `apps/web/src/modulos/pesquisa/components/como-funciona.tsx`
- `apps/web/src/modulos/pesquisa/components/cover.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-card.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-estrela.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-juntar-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-secoes.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-selo.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-tipo.tsx`
- `apps/web/src/modulos/pesquisa/components/filtro-etiquetas.tsx`
- `apps/web/src/modulos/pesquisa/components/format-icon.tsx`
- `apps/web/src/modulos/pesquisa/components/google-bloco-gasto.tsx`
- `apps/web/src/modulos/pesquisa/components/google-busca-card.tsx`
- `apps/web/src/modulos/pesquisa/components/google-captura.tsx`
- `apps/web/src/modulos/pesquisa/components/google-chip-pagina.tsx`
- `apps/web/src/modulos/pesquisa/components/google-filtro-paginas.tsx`
- `apps/web/src/modulos/pesquisa/components/google-modelo.tsx`
- `apps/web/src/modulos/pesquisa/components/google-pagina-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/google-paginas.tsx`
- `apps/web/src/modulos/pesquisa/components/google-painel.tsx`
- `apps/web/src/modulos/pesquisa/components/google-selo-ruido.tsx`
- `apps/web/src/modulos/pesquisa/components/google-selos.tsx`
- `apps/web/src/modulos/pesquisa/components/google-sintese.tsx`
- `apps/web/src/modulos/pesquisa/components/google-varrer.tsx`
- `apps/web/src/modulos/pesquisa/components/historico-lista.tsx`
- `apps/web/src/modulos/pesquisa/components/mix-panel.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-anuncios.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-custo.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-envio.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-google.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-onde.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-opcoes.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-pais.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-rascunhos.ts`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-redes.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-validacao.ts`
- `apps/web/src/modulos/pesquisa/components/pedido-card.tsx`
- `apps/web/src/modulos/pesquisa/components/pedido-estado.tsx`
- `apps/web/src/modulos/pesquisa/components/pedidos-recentes.tsx`
- `apps/web/src/modulos/pesquisa/components/perfil-card.tsx`
- `apps/web/src/modulos/pesquisa/components/post-card.tsx`
- `apps/web/src/modulos/pesquisa/components/post-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/publicacoes-da-conta.tsx`
- `apps/web/src/modulos/pesquisa/components/rede-icone.tsx`
- `apps/web/src/modulos/pesquisa/components/redirecionar-lista.tsx`
- `apps/web/src/modulos/pesquisa/components/seletor-de-rede.tsx`

**`apps/web/src/modulos/pesquisa/data/`**: Pantalla: datos de ejemplo del módulo.

- `apps/web/src/modulos/pesquisa/data/demo.ts`

**`apps/web/src/modulos/pesquisa/i18n/`**: Idiomas: los textos del módulo en portugués, inglés y español.

- `apps/web/src/modulos/pesquisa/i18n/en.ts`
- `apps/web/src/modulos/pesquisa/i18n/es.ts`
- `apps/web/src/modulos/pesquisa/i18n/pt.ts`

**`apps/web/src/modulos/pesquisa/lib/`**: Pantalla: pedidos al servidor, tipos y cálculos del módulo.

- `apps/web/src/modulos/pesquisa/lib/analise.ts`
- `apps/web/src/modulos/pesquisa/lib/api-etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/api-google.ts`
- `apps/web/src/modulos/pesquisa/lib/api.ts`
- `apps/web/src/modulos/pesquisa/lib/bloqueio.ts`
- `apps/web/src/modulos/pesquisa/lib/etiquetas.test.ts`
- `apps/web/src/modulos/pesquisa/lib/etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/filtro-etiqueta.ts`
- `apps/web/src/modulos/pesquisa/lib/google-captura.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-captura.ts`
- `apps/web/src/modulos/pesquisa/lib/google-modelo.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-modelo.ts`
- `apps/web/src/modulos/pesquisa/lib/google-varredura.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-varredura.ts`
- `apps/web/src/modulos/pesquisa/lib/google.ts`
- `apps/web/src/modulos/pesquisa/lib/grupo-etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/novo-pedido.test.ts`
- `apps/web/src/modulos/pesquisa/lib/novo-pedido.ts`
- `apps/web/src/modulos/pesquisa/lib/queries.ts`
- `apps/web/src/modulos/pesquisa/lib/redes.test.ts`
- `apps/web/src/modulos/pesquisa/lib/redes.ts`
- `apps/web/src/modulos/pesquisa/lib/types.ts`

**`apps/web/src/modulos/pesquisa/pages/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/pesquisa/pages/acompanhado.tsx`
- `apps/web/src/modulos/pesquisa/pages/google.tsx`
- `apps/web/src/modulos/pesquisa/pages/novo.tsx`
- `apps/web/src/modulos/pesquisa/pages/perfil.tsx`
- `apps/web/src/modulos/pesquisa/pages/redes.tsx`

**`apps/web/src/modulos/pesquisa/pages/anuncios/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/pesquisa/pages/anuncios/index.tsx`
- `apps/web/src/modulos/pesquisa/pages/anuncios/pedido.tsx`

**`apps/web/src/modulos/pesquisa/pages/concorrentes/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/pesquisa/pages/concorrentes/concorrente.tsx`
- `apps/web/src/modulos/pesquisa/pages/concorrentes/google-busca.tsx`

**`apps/web/src/modulos/pesquisa/pages/etiquetas/`**: Pantalla: las páginas completas del módulo.

- `apps/web/src/modulos/pesquisa/pages/etiquetas/etiqueta.tsx`
- `apps/web/src/modulos/pesquisa/pages/etiquetas/index.tsx`

**`docs/modulos/pesquisa/`**: Esta documentación, en portugués, inglés y español.

- `docs/modulos/pesquisa/INSTALAR.es.md`
- `docs/modulos/pesquisa/INSTALAR.md`
- `docs/modulos/pesquisa/INSTALL.md`

**`modulos/`**: La tarjeta de identidad del módulo: nombre, versión y de qué módulos depende.

- `modulos/pesquisa.json`

**`modulos/arquivos/`**: La lista de archivos del módulo, con la huella digital de cada uno. El comando de verificación usa esta lista.

- `modulos/arquivos/pesquisa.json`

Total: 203 archivos.

## Si algo sale mal

| Lo que aparece | Qué hacer |
|---|---|
| `El módulo "pesquisa" necesita el módulo ...` | Instala el módulo que pide el mensaje y ejecuta de nuevo. |
| `Estos archivos ya existen y son distintos del zip` | Alguien editó archivos del módulo. Ejecuta de nuevo con `--sobrescrever`: el instalador guarda una copia de tus archivos en `.clonador-backup`. |
| `pnpm modulo verificar pesquisa` muestra ✗ en "archivo(s) que faltan" | Ejecuta el instalador de nuevo con el mismo zip. Solo vuelve a poner lo que falta. |
| El menú no muestra el módulo | Reinicia el servidor y recarga la página (Cmd+Shift+R). |

## Quitar

```bash
pnpm modulo remover pesquisa
```

El comando borra solo los archivos que siguen como se instalaron. Los datos del módulo siguen en la base de datos, así que instalar de nuevo trae todo de vuelta.
