import AssistantWidget from '@/components/AssistantWidget';

/** Ruta pensada para <iframe>: solo el widget, fondo transparente. Ver public/embed.js */
export default function EmbedPage() {
  return (
    <>
      <style>{'html,body{background:transparent!important}'}</style>
      <div className="h-screen"><AssistantWidget embedded /></div>
    </>
  );
}
