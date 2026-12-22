// Cliente sin sesión para las direcciones públicas de los emails (/ec clic, /eo apertura, /eb baja). Solo usa funciones con token.
import { createClient } from "@supabase/supabase-js";

export const publico = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
export const esUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s);
