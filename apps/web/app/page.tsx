import AssistantWidget from '@/components/AssistantWidget';

const features = [
  ['Personalidad configurable', 'Tono, estilo, límites y modos de conversación, versionados.'],
  ['Skills expandibles', 'Cada capacidad es un módulo con permisos mínimos y timeout.'],
  ['Multi-modelo', 'Gemini, Grok o Claude, con reglas de enrutamiento y fallback.'],
  ['Motores C++ y Python', 'Cálculo pesado aislado detrás de contratos firmados y validados.'],
  ['Memoria', 'Sesión en Redis y hechos persistentes en MongoDB.'],
];

/** Página de demostración: así se ve el asistente dentro de un sitio web. */
export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-6 pb-40 pt-20">
      <h1 className="text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[1.05] tracking-tight">Bot Asistente</h1>
      <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-slate2">
        Un asistente conversacional de código abierto, listo para incrustar en cualquier web. Escríbele en el recuadro de abajo.
      </p>
      <dl className="mt-14 divide-y divide-ink/10 border-y border-ink/10">
        {features.map(([name, desc]) => (
          <div key={name} className="grid gap-1 py-4 sm:grid-cols-[13rem_1fr]">
            <dt className="font-medium">{name}</dt>
            <dd className="text-slate2">{desc}</dd>
          </div>
        ))}
      </dl>
      <AssistantWidget />
    </main>
  );
}
