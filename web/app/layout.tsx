import type { Metadata } from "next";
import "./style.css";

export const metadata: Metadata = { title: "MktSim | Market Simulation" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-US"><body>{children}</body></html>;
}
