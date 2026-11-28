import type { Metadata } from "next";
import "./style.css";

export const metadata: Metadata = { title: "Kargueiro | Simulação de mercado" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
