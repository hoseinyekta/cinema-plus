import type { HTMLAttributes } from "react";

export function Card({ className = "", ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={`glass rounded-2xl p-4 shadow-xl shadow-black/30 ${className}`} />;
}
