export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="mb-5 flex items-center gap-2 overflow-x-auto text-xs sm:text-sm" aria-label="مراحل رزرو">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === current ? "step" : undefined}>
          <span
            className={`grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${
              i < current
                ? "border-emerald-500 bg-emerald-500 text-black"
                : i === current
                  ? "border-amber-400 bg-amber-400 text-black"
                  : "border-neutral-700 text-neutral-400"
            }`}
          >
            {(i + 1).toLocaleString("fa-IR")}
          </span>
          <span className={i === current ? "font-bold text-amber-300" : "text-neutral-400"}>{s}</span>
          {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-neutral-700 sm:w-10" />}
        </li>
      ))}
    </ol>
  );
}
