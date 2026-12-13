import { PestanasConfig } from "@/configuracion/PestanasConfig";

export default function LayoutConfiguracion({ children }: { children: React.ReactNode }) {
  return <><div className="config-cab"><PestanasConfig /></div>{children}</>;
}
