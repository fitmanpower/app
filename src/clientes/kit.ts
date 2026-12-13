"use client";
// Todo lo que necesita una página del módulo: estado, reglas, navegación.
import { useRouter } from "next/navigation";
import { useClientes } from "./Contexto";
import { dom } from "./dominio";

export function useKit() {
  const c = useClientes();
  const router = useRouter();
  return { ...c, d: dom(c.S), go: (h: string) => router.push(h) };
}
export type Kit = ReturnType<typeof useKit>;

// Direcciones de las páginas del módulo.
export const R = {
  inicio: "/clientes",
  lista: "/clientes/lista",
  ficha: (id: string, pestana = "planificacion") => `/clientes/ficha/${id}/${pestana}`,
  app: (id?: string) => (id ? `/clientes/app/${id}` : "/clientes/app"),
  libreria: (sub: string) => `/clientes/libreria/${sub}`,
  agenda: (sub: string) => `/clientes/agenda/${sub}`,
};
