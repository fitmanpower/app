"use client";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

export default function Salir() {
  useEffect(() => {
    supabase().auth.signOut().finally(() => window.location.replace("/login"));
  }, []);
  return <div className="center">Cerrando sesión…</div>;
}
