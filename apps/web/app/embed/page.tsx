import MariaWidget from '@/components/MariaWidget';

/** Ruta pensada para <iframe>: solo el widget, fondo transparente. Ver public/embed.js */
export default function EmbedPage() {
  return (
    <>
      <style>{'html,body{background:transparent!important}'}</style>
      <div className="h-screen"><MariaWidget embedded /></div>
    </>
  );
}
