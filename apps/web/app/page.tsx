import MariaWidget from '@/components/MariaWidget';

const products = [
  ['Software DT', 'Reservas y gestión empresarial en tiempo real.'],
  ['Digital Twin DT', 'De video y fotos a gemelos digitales 3D.'],
  ['Drone DT', 'Tienda y administración para una fábrica de drones industriales.'],
  ['Emerald DT', 'Activos de alto valor y e-commerce.'],
  ['Radar Drone DT', 'Detección y seguimiento de drones por radar.'],
  ['Education DT', 'Notas que llegan al instante a estudiantes y familias.'],
];

/** Página de demostración: así se ve María dentro de un sitio web. */
export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-6 pb-40 pt-20">
      <h1 className="text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[1.05] tracking-tight">Software DT</h1>
      <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed text-slate2">
        Arquitectura de software y gemelos digitales desde Bogotá. Escríbele a María en el recuadro de abajo: conoce cada producto y te responde en el momento.
      </p>
      <dl className="mt-14 divide-y divide-ink/10 border-y border-ink/10">
        {products.map(([name, desc]) => (
          <div key={name} className="grid gap-1 py-4 sm:grid-cols-[11rem_1fr]">
            <dt className="font-medium">{name}</dt>
            <dd className="text-slate2">{desc}</dd>
          </div>
        ))}
      </dl>
      <MariaWidget />
    </main>
  );
}
