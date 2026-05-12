import { Sparkles, Shapes, Sigma, Wand2 } from "lucide-react";
import MathStudio from "../components/MathStudio";

const prompts = [
  "Graph y = x^2 - z^2 as a saddle surface.",
  "Show a sine wave curve in 3D and explain amplitude.",
  "Visualize y = sin(x) * cos(z) as a colorful wave surface."
];

export default function Home() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">
          <Sigma size={24} />
        </div>
        <div>
          <p className="eyebrow">Tjabane Lab</p>
          <h1>Math Studio</h1>
        </div>
        <div className="topbar-actions" aria-label="Learning modes">
          <span><Shapes size={16} /> Geometry</span>
          <span><Sparkles size={16} /> 3D Thinking</span>
        </div>
      </header>

      <section className="workspace">
        <aside className="lesson-rail" aria-label="Lesson focus">
          <div className="lesson-block active">
            <Wand2 size={18} />
            <div>
              <h2>Shape Lab</h2>
              <p>Type equations and turn them into animated 3D lessons.</p>
            </div>
          </div>
          <div className="prompt-stack" aria-label="Starter prompts">
            {prompts.map((prompt) => (
              <code key={prompt}>{prompt}</code>
            ))}
          </div>
        </aside>

        <MathStudio />
      </section>
    </main>
  );
}
