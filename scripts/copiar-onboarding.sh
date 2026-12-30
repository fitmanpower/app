#!/bin/sh
# Copia a la función mkt-onboarding la lógica que comparte con la web. Deno pide la extensión en los imports; los tipos que vienen de la interfaz se quedan en «any».
set -e
cd "$(dirname "$0")/.."
F=supabase/functions/mkt-onboarding
mkdir -p $F/clientes/nutri/recetario
cp src/productos/onboarding/onboarding.ts src/productos/onboarding/redactar.ts supabase/functions/mkt-contratos/correo.ts supabase/functions/_compartido/envio-email.ts $F/
for x in altas base modelo seguimiento nutri/motor nutri/datos-equipo nutri/datos-recetario nutri/cuestionario nutri/estado nutri/familias nutri/recetario/clasificar nutri/recetario/preparacion nutri/recetario/recetas nutri/recetario/platos; do
  sed -E -e 's#^import type \{ (Kit|Datos) \} from .*#// deno-lint-ignore no-explicit-any\ntype \1 = Record<string, any>;#' \
    -e "s#from '(\.[^']+)\.json'.*#from '\1.ts'#" -e 's#from "(\.[^"]+)\.json"#from "\1.ts"#' -e '/\.ts"/!s#from "(\.[^"]+)"#from "\1.ts"#' src/clientes/$x.ts > $F/clientes/$x.ts
done
{ echo '// deno-lint-ignore-file'; printf 'export default '; cat src/clientes/nutri/evaluacion-preguntas.json; } > $F/clientes/nutri/evaluacion-preguntas.ts
{ echo '// deno-lint-ignore-file'; printf 'export default '; cat src/clientes/nutri/recetario/rangos.json; } > $F/clientes/nutri/recetario/rangos.ts
